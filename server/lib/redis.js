import IORedis from 'ioredis';

const TTL_MS = 45 * 1000;
const localOnline = new Map();
const localListening = new Map();
const localPlViews = new Map();
const localPlViewers = new Map();

let tcpClient = null;

function getVpsConfig() {
  const key = String(process.env.MUSIC_API_KEY || '').trim();
  if (!key) return null;
  const base = String(process.env.MUSIC_API_BASE || 'https://api.neyhraplayground.my.id').trim().replace(/\/+$/, '');
  return base ? { base, key } : null;
}

function getTcpUrl() {
  return String(process.env.REDIS_URL || '').trim();
}

function getUpstashConfig() {
  const url = String(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').trim();
  const token = String(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '').trim();
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

function shouldUseVpsPrimary() {
  if (String(process.env.PREFER_EXTERNAL_REDIS || '').trim() === '1') return false;
  return Boolean(getVpsConfig());
}

export function isVpsCacheConfigured() {
  return shouldUseVpsPrimary();
}

export function isRedisConfigured() {
  return Boolean(shouldUseVpsPrimary() || getTcpUrl() || getUpstashConfig());
}

export function getCacheBackendName() {
  if (shouldUseVpsPrimary()) return 'vps';
  if (getTcpUrl() || getUpstashConfig()) return 'redis';
  return 'memory';
}

function getTcpClient() {
  if (tcpClient) return tcpClient;
  const url = getTcpUrl();
  if (!url) return null;
  const opts = {
    maxRetriesPerRequest: 2,
    connectTimeout: 5000,
    enableReadyCheck: false,
    ...(url.startsWith('rediss://') ? { tls: {} } : {}),
  };
  tcpClient = new IORedis(url, opts);
  tcpClient.on('error', (e) => console.error('[redis]', e.message));
  return tcpClient;
}

async function runRedisPipeline(commands, timeoutMs = 4000) {
  const client = getTcpClient();
  if (client) {
    const p = client.pipeline();
    for (const [cmd, ...args] of commands) {
      p.call(cmd, ...args);
    }
    const rows = await Promise.race([
      p.exec(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Redis TCP timeout')), timeoutMs))
    ]);
    return rows.map(([err, result]) => {
      if (err) throw err;
      return { result };
    });
  }

  const upstash = getUpstashConfig();
  if (!upstash) throw new Error('Redis is not configured');
  const res = await fetch(`${upstash.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${upstash.token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`Redis HTTP ${res.status}`);
  return res.json();
}

/* ---------- Fast Shared JSON Cache (Primary: VPS NeyhraAPI, Fallback: Redis) ---------- */
export async function redisGetJson(key, timeoutMs = 1500) {
  if (!key) return undefined;
  const cleanKey = String(key).trim().slice(0, 240);
  if (!cleanKey) return undefined;

  if (shouldUseVpsPrimary()) {
    const vps = getVpsConfig();
    try {
      const res = await fetch(
        `${vps.base}/api/music/cache?key=${encodeURIComponent(cleanKey)}&touch=0`,
        {
          headers: { 'X-Music-Key': vps.key },
          signal: AbortSignal.timeout(timeoutMs)
        }
      );
      if (!res.ok) return undefined;
      const data = await res.json().catch(() => null);
      return data && data.hit ? data.value : undefined;
    } catch {
      return undefined;
    }
  }

  if (!getTcpUrl() && !getUpstashConfig()) return undefined;
  try {
    const res = await runRedisPipeline([['GET', cleanKey]], timeoutMs);
    const raw = res?.[0]?.result;
    if (!raw || typeof raw !== 'string') return undefined;
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export function redisSetJson(key, value, ttlSeconds = 1800) {
  if (!key || value === undefined) return;
  const cleanKey = String(key).trim().slice(0, 240);
  if (!cleanKey) return;
  const ttl = Math.max(30, Math.floor(Number(ttlSeconds) || 1800));

  if (shouldUseVpsPrimary()) {
    const vps = getVpsConfig();
    fetch(`${vps.base}/api/music/cache`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Music-Key': vps.key },
      body: JSON.stringify({ key: cleanKey, value, ttlSeconds: ttl }),
      signal: AbortSignal.timeout(3500)
    }).catch(() => {});
    return;
  }

  if (!getTcpUrl() && !getUpstashConfig()) return;
  try {
    const payload = JSON.stringify(value);
    runRedisPipeline([['SET', cleanKey, payload, 'EX', String(ttl)]], 2000).catch(() => {});
  } catch {}
}

export function redisDel(key) {
  if (!key) return;
  const cleanKey = String(key).trim().slice(0, 240);
  if (!cleanKey) return;

  if (shouldUseVpsPrimary()) {
    const vps = getVpsConfig();
    fetch(`${vps.base}/api/music/cache?key=${encodeURIComponent(cleanKey)}`, {
      method: 'DELETE',
      headers: { 'X-Music-Key': vps.key },
      signal: AbortSignal.timeout(2000)
    }).catch(() => {});
    return;
  }

  if (!getTcpUrl() && !getUpstashConfig()) return;
  runRedisPipeline([['DEL', cleanKey]], 1500).catch(() => {});
}

/* ---------- Live Presence Heartbeat (Primary: VPS RAM, Fallback: Redis / Local Map) ---------- */
export async function recordPresenceHeartbeat({ sessionId, playing = false }) {
  const sid = String(sessionId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  const now = Date.now();
  const cutoff = now - TTL_MS;

  if (shouldUseVpsPrimary()) {
    const vps = getVpsConfig();
    try {
      const res = await fetch(`${vps.base}/api/music/presence`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Music-Key': vps.key },
        body: JSON.stringify({ sessionId: sid, playing: Boolean(playing) }),
        signal: AbortSignal.timeout(2500)
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && data.success) {
          return {
            onlineCount: Math.max(1, Number(data.onlineCount || 0)),
            listeningCount: Math.max(playing ? 1 : 0, Number(data.listeningCount || 0)),
            backend: 'vps'
          };
        }
      }
    } catch {
      // Fall through to local in-memory counter if VPS is temporarily unreachable
    }
  } else if (getTcpUrl() || getUpstashConfig()) {
    try {
      const cmds = [];
      if (sid) cmds.push(['ZADD', 'nm:online', String(now), sid]);
      cmds.push(['ZREMRANGEBYSCORE', 'nm:online', '0', String(cutoff)]);
      cmds.push(['ZCARD', 'nm:online']);

      if (sid) {
        if (playing) cmds.push(['ZADD', 'nm:listening', String(now), sid]);
        else cmds.push(['ZREM', 'nm:listening', sid]);
      }
      cmds.push(['ZREMRANGEBYSCORE', 'nm:listening', '0', String(cutoff)]);
      cmds.push(['ZCARD', 'nm:listening']);

      const results = await runRedisPipeline(cmds);
      const onlineIdx = sid ? 2 : 1;
      const listenIdx = results.length - 1;
      return {
        onlineCount: Math.max(1, Number(results[onlineIdx]?.result || 0)),
        listeningCount: Math.max(playing ? 1 : 0, Number(results[listenIdx]?.result || 0)),
        backend: 'redis'
      };
    } catch {
      // Fall through to in-memory counter
    }
  }

  if (sid) {
    localOnline.set(sid, now);
    if (playing) localListening.set(sid, now);
    else localListening.delete(sid);
  }
  for (const [k, ts] of localOnline) {
    if (ts < cutoff) localOnline.delete(k);
  }
  for (const [k, ts] of localListening) {
    if (ts < cutoff) localListening.delete(k);
  }

  return {
    onlineCount: Math.max(1, localOnline.size),
    listeningCount: Math.max(playing ? 1 : 0, localListening.size),
    backend: 'memory'
  };
}

/* ---------- Playlist Visitor Tracking (Primary: VPS RAM+Disk, Fallback: Redis / Local Map) ---------- */
export async function recordPlaylistViewRedis(id, viewer = {}) {
  const cleanId = String(id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  if (!cleanId) return { views: 0, viewers: [], backend: 'memory' };
  const viewerName = String(viewer.name || 'Tamu').trim().slice(0, 40) || 'Tamu';
  const viewerAvatar = String(viewer.avatar || '').slice(0, 120000);
  const viewerKey = String(viewer.key || viewerName.toLowerCase()).replace(/[^A-Za-z0-9_:@.-]/g, '').slice(0, 64);
  const now = Date.now();
  const entry = { key: viewerKey, name: viewerName, avatar: viewerAvatar, viewedAt: now };

  if (shouldUseVpsPrimary()) {
    const vps = getVpsConfig();
    try {
      const res = await fetch(`${vps.base}/api/music/playlist-views`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Music-Key': vps.key },
        body: JSON.stringify({ id: cleanId, viewer: entry }),
        signal: AbortSignal.timeout(3000)
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && data.success) {
          return {
            views: Number(data.views || 1),
            viewers: Array.isArray(data.viewers) ? data.viewers : [],
            backend: 'vps'
          };
        }
      }
    } catch {
      // Fallback to local memory
    }
  } else if (getTcpUrl() || getUpstashConfig()) {
    try {
      const viewsKey = `nm:pl:views:${cleanId}`;
      const viewersKey = `nm:pl:viewers:${cleanId}`;
      const res = await runRedisPipeline([
        ['INCR', viewsKey],
        ['HSET', viewersKey, viewerKey, JSON.stringify(entry)],
        ['HGETALL', viewersKey]
      ]);
      const views = Number(res[0]?.result || 1);
      const rawHash = res[2]?.result;
      const viewers = parseRedisHashViewers(rawHash);
      return { views, viewers, backend: 'redis' };
    } catch {
      // Fallback to local memory
    }
  }

  const nextViews = Number(localPlViews.get(cleanId) || 0) + 1;
  localPlViews.set(cleanId, nextViews);
  if (!localPlViewers.has(cleanId)) localPlViewers.set(cleanId, new Map());
  localPlViewers.get(cleanId).set(viewerKey, entry);
  const viewers = Array.from(localPlViewers.get(cleanId).values())
    .sort((a, b) => (b.viewedAt || 0) - (a.viewedAt || 0))
    .slice(0, 50);
  return { views: nextViews, viewers, backend: 'memory' };
}

export async function getPlaylistViewsRedis(id) {
  const cleanId = String(id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  if (!cleanId) return { views: 0, viewers: [], backend: 'memory' };

  if (shouldUseVpsPrimary()) {
    const vps = getVpsConfig();
    try {
      const res = await fetch(
        `${vps.base}/api/music/playlist-views?id=${encodeURIComponent(cleanId)}`,
        {
          headers: { 'X-Music-Key': vps.key },
          signal: AbortSignal.timeout(2500)
        }
      );
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && data.success) {
          return {
            views: Number(data.views || 0),
            viewers: Array.isArray(data.viewers) ? data.viewers : [],
            backend: 'vps'
          };
        }
      }
    } catch {
      // Fallback to local memory
    }
  } else if (getTcpUrl() || getUpstashConfig()) {
    try {
      const res = await runRedisPipeline([
        ['GET', `nm:pl:views:${cleanId}`],
        ['HGETALL', `nm:pl:viewers:${cleanId}`]
      ]);
      const views = Number(res[0]?.result || 0);
      const viewers = parseRedisHashViewers(res[1]?.result);
      return { views, viewers, backend: 'redis' };
    } catch {}
  }

  const views = Number(localPlViews.get(cleanId) || 0);
  const map = localPlViewers.get(cleanId);
  const viewers = map
    ? Array.from(map.values()).sort((a, b) => (b.viewedAt || 0) - (a.viewedAt || 0)).slice(0, 50)
    : [];
  return { views, viewers, backend: 'memory' };
}

function parseRedisHashViewers(raw) {
  const out = [];
  if (Array.isArray(raw)) {
    for (let i = 1; i < raw.length; i += 2) {
      try {
        const parsed = JSON.parse(raw[i]);
        if (parsed && parsed.name) out.push(parsed);
      } catch {}
    }
  } else if (raw && typeof raw === 'object') {
    for (const val of Object.values(raw)) {
      try {
        const parsed = typeof val === 'string' ? JSON.parse(val) : val;
        if (parsed && parsed.name) out.push(parsed);
      } catch {}
    }
  }
  return out.sort((a, b) => (b.viewedAt || 0) - (a.viewedAt || 0)).slice(0, 50);
}
