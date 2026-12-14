import IORedis from 'ioredis';

const TTL_MS = 45 * 1000;
const localOnline = new Map();
const localListening = new Map();
const localPlViews = new Map();
const localPlViewers = new Map();

let tcpClient = null;

function getTcpUrl() {
  return String(process.env.REDIS_URL || '').trim();
}

function getUpstashConfig() {
  const url = String(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').trim();
  const token = String(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '').trim();
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

export function isRedisConfigured() {
  return Boolean(getTcpUrl() || getUpstashConfig());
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

/* ---------- Fast Shared JSON Cache (L2 Redis for Vercel Serverless instances) ---------- */
export async function redisGetJson(key, timeoutMs = 1200) {
  if (!isRedisConfigured() || !key) return undefined;
  try {
    const res = await runRedisPipeline([['GET', String(key)]], timeoutMs);
    const raw = res?.[0]?.result;
    if (!raw || typeof raw !== 'string') return undefined;
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export function redisSetJson(key, value, ttlSeconds = 1800) {
  if (!isRedisConfigured() || !key || value === undefined) return;
  try {
    const payload = JSON.stringify(value);
    const ttl = Math.max(30, Math.floor(Number(ttlSeconds) || 1800));
    runRedisPipeline([['SET', String(key), payload, 'EX', String(ttl)]], 2000).catch(() => {});
  } catch {}
}

export function redisDel(key) {
  if (!isRedisConfigured() || !key) return;
  runRedisPipeline([['DEL', String(key)]], 1500).catch(() => {});
}

export async function recordPresenceHeartbeat({ sessionId, playing = false }) {
  const sid = String(sessionId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  const now = Date.now();
  const cutoff = now - TTL_MS;

  if (isRedisConfigured()) {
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
    } catch (e) {
      // Fall through to in-memory counter if Redis is temporarily unreachable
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

/* ---------- Playlist Visitor Tracking in Redis (REDIS_URL / Upstash REST + local Map fallback) ---------- */
export async function recordPlaylistViewRedis(id, viewer = {}) {
  const cleanId = String(id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  if (!cleanId) return { views: 0, viewers: [], backend: 'memory' };
  const viewerName = String(viewer.name || 'Tamu').trim().slice(0, 40) || 'Tamu';
  const viewerAvatar = String(viewer.avatar || '').slice(0, 120000);
  const viewerKey = String(viewer.key || viewerName.toLowerCase()).replace(/[^A-Za-z0-9_:@.-]/g, '').slice(0, 64);
  const now = Date.now();
  const entry = { key: viewerKey, name: viewerName, avatar: viewerAvatar, viewedAt: now };

  if (isRedisConfigured()) {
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
    } catch (e) {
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

  if (isRedisConfigured()) {
    try {
      const res = await runRedisPipeline([
        ['GET', `nm:pl:views:${cleanId}`],
        ['HGETALL', `nm:pl:viewers:${cleanId}`]
      ]);
      const views = Number(res[0]?.result || 0);
      const viewers = parseRedisHashViewers(res[1]?.result);
      return { views, viewers, backend: 'redis' };
    } catch (e) {}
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
      } catch (e) {}
    }
  } else if (raw && typeof raw === 'object') {
    for (const val of Object.values(raw)) {
      try {
        const parsed = typeof val === 'string' ? JSON.parse(val) : val;
        if (parsed && parsed.name) out.push(parsed);
      } catch (e) {}
    }
  }
  return out.sort((a, b) => (b.viewedAt || 0) - (a.viewedAt || 0)).slice(0, 50);
}
