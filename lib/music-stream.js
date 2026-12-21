import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { ytdlpLimiter } from './cpu-guard.js';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { originOf } from './http.js';

const execFileP = promisify(execFile);

const YT_PLAYER_API = 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false';
const IOS_VERSION = '21.03.38';
const IOS_UA = 'com.google.ios.youtube/21.03.38 (iPhone16,2; U; CPU iOS 18_1_0 like Mac OS X;)';
const VR_VERSION = '1.61.48';
const VR_UA = 'com.google.android.apps.youtube.vr.oculus/1.61.48 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip';
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const YT_COOKIE_FILE = fileURLToPath(new URL('../cookie/youtube.txt', import.meta.url));

/* ---------- Persistent VPS Disk Audio Cache Config ---------- */
const AUDIO_CACHE_DIR = fileURLToPath(new URL('../.data/music-audio', import.meta.url));
const MAX_CACHE_BYTES = Math.max(128, Number(process.env.MUSIC_AUDIO_CACHE_MAX_MB) || 2048) * 1024 * 1024; // default 2 GB
const MAX_CACHE_FILES = Math.max(50, Number(process.env.MUSIC_AUDIO_CACHE_MAX_FILES) || 500);
const MAX_SINGLE_FILE_BYTES = 45 * 1024 * 1024; // skip caching >45 MB (mis. mix 2 jam)
const DISK_TTL_MS = Math.max(1, Number(process.env.MUSIC_AUDIO_CACHE_TTL_DAYS) || 14) * 24 * 3600 * 1000;

const STREAM_TTL_MS = 25 * 60_000; // 25 menit untuk URL kandidat upstream
const SIG_TTL_MS = 2 * 60 * 60_000; // 2 jam untuk signed stream URL
const CONNECT_TIMEOUT_MS = 15_000; // hanya untuk fase koneksi/header, BUKAN selama body streaming

/* ---------- F5: statistik X-Audio-Cache HIT/MISS (jendela 10 menit) ----------
 * Rasio dipantau via log periodik 1 baris + endpoint /api/music/health. */
const audioCacheStats = { hit: 0, miss: 0 };
function noteCacheHit() { audioCacheStats.hit++; }
function noteCacheMiss() { audioCacheStats.miss++; }
const statsLogTimer = setInterval(() => {
  const total = audioCacheStats.hit + audioCacheStats.miss;
  if (total > 0) {
    console.log(`[music-stream] cache 10m: ${audioCacheStats.hit} HIT / ${audioCacheStats.miss} MISS (${Math.round((audioCacheStats.hit * 100) / total)}%)`);
  }
  audioCacheStats.hit = 0;
  audioCacheStats.miss = 0;
}, 10 * 60 * 1000);
statsLogTimer.unref?.();

const candidateCache = new Map(); // videoId -> { candidate, exp }
const resolveInFlight = new Map(); // videoId -> Promise<candidate>
const downloadInFlight = new Map(); // videoId -> Promise<meta|null>

/* In-memory index of files already saved on VPS disk (O(1) lookup) */
const diskIndex = new Map(); // videoId -> { id, ext, mimeType, durationSeconds, size, engine, cachedAt, lastAccessed, etag }
let diskTotalBytes = 0;
let diskInitialized = false;

function initDiskCache() {
  if (diskInitialized) return;
  diskInitialized = true;
  try {
    fs.mkdirSync(AUDIO_CACHE_DIR, { recursive: true });
    const now = Date.now();
    const files = fs.readdirSync(AUDIO_CACHE_DIR);
    for (const f of files) {
      if (f.endsWith('.part')) {
        try { fs.unlinkSync(path.join(AUDIO_CACHE_DIR, f)); } catch {}
        continue;
      }
      if (!f.endsWith('.json')) continue;
      const metaPath = path.join(AUDIO_CACHE_DIR, f);
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        if (!meta?.id || !meta?.ext) {
          fs.unlinkSync(metaPath);
          continue;
        }
        const audioPath = path.join(AUDIO_CACHE_DIR, `${meta.id}.${meta.ext}`);
        if (!fs.existsSync(audioPath) || (meta.cachedAt && now - meta.cachedAt > DISK_TTL_MS)) {
          try { fs.unlinkSync(audioPath); } catch {}
          try { fs.unlinkSync(metaPath); } catch {}
          continue;
        }
        const stat = fs.statSync(audioPath);
        if (stat.size < 4096) {
          try { fs.unlinkSync(audioPath); } catch {}
          try { fs.unlinkSync(metaPath); } catch {}
          continue;
        }
        meta.size = stat.size;
        meta.lastAccessed = meta.lastAccessed || meta.cachedAt || now;
        meta.etag = meta.etag || `"nm-${meta.id}-${stat.size}"`;
        diskIndex.set(meta.id, meta);
        diskTotalBytes += stat.size;
      } catch {
        try { fs.unlinkSync(metaPath); } catch {}
      }
    }
    pruneDiskCache();
  } catch (e) {
    console.error('[music-stream] disk cache init error:', e.message);
  }
}

function removeDiskEntry(videoId) {
  const meta = diskIndex.get(videoId);
  if (meta) {
    diskIndex.delete(videoId);
    diskTotalBytes = Math.max(0, diskTotalBytes - (meta.size || 0));
    try { fs.unlinkSync(path.join(AUDIO_CACHE_DIR, `${meta.id}.${meta.ext}`)); } catch {}
    try { fs.unlinkSync(path.join(AUDIO_CACHE_DIR, `${meta.id}.json`)); } catch {}
  }
}

function pruneDiskCache() {
  if (diskTotalBytes <= MAX_CACHE_BYTES && diskIndex.size <= MAX_CACHE_FILES) return;
  const entries = [...diskIndex.values()].sort((a, b) => (a.lastAccessed || 0) - (b.lastAccessed || 0));
  for (const entry of entries) {
    if (diskTotalBytes <= MAX_CACHE_BYTES * 0.9 && diskIndex.size <= MAX_CACHE_FILES) break;
    removeDiskEntry(entry.id);
  }
}

function getDiskCached(videoId) {
  initDiskCache();
  const meta = diskIndex.get(videoId);
  if (!meta) return null;
  if (meta.cachedAt && Date.now() - meta.cachedAt > DISK_TTL_MS) {
    removeDiskEntry(videoId);
    return null;
  }
  const filePath = path.join(AUDIO_CACHE_DIR, `${meta.id}.${meta.ext}`);
  if (!fs.existsSync(filePath)) {
    diskIndex.delete(videoId);
    diskTotalBytes = Math.max(0, diskTotalBytes - (meta.size || 0));
    return null;
  }
  meta.lastAccessed = Date.now();
  return { ...meta, filePath };
}

function extFromMime(mimeType) {
  const m = String(mimeType || '').toLowerCase();
  if (m.includes('webm')) return 'webm';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  if (m.includes('ogg')) return 'ogg';
  return 'm4a';
}

/* ---------- F4: unduhan aktif bersama (single-flight) per videoId ----------
 * Satu unduhan (tee /play ATAU background) = SATU koneksi upstream ke googlevideo.
 * Request lain untuk videoId yang sama dilayani dari file .part yang sedang
 * tumbuh (poll ringan), sehingga 2 pengguna memutar lagu dingin yang sama
 * tetap hanya membuka 1 koneksi upstream. */
const activeDownloads = new Map(); // videoId -> ctx {partPath, finalPath, ext, expectedTotal, mimeType, done, failed, readers}
const pendingBgTimers = new Map(); // videoId -> { timer, candidate } (probe non-zero-range: unduhan tertunda 50s)
const DELAYED_BG_MS = Math.max(1000, Number(process.env.MUSIC_DELAYED_BG_MS) || 50_000); // 45-60s default; env untuk test
const JOINER_FIRST_BYTE_TIMEOUT_MS = 25_000;
const JOINER_POLL_MS = 120;

function makeDownloadCtx(videoId, ext, kind) {
  const finalPath = path.join(AUDIO_CACHE_DIR, `${videoId}.${ext}`);
  return {
    videoId,
    kind, // 'tee' | 'bg'
    finalPath,
    partPath: `${finalPath}.${Date.now()}.part`,
    metaPath: path.join(AUDIO_CACHE_DIR, `${videoId}.json`),
    ext,
    expectedTotal: 0,
    mimeType: 'audio/mp4',
    done: false,
    failed: false,
    ownerGone: false, // tee: response owner sudah terputus
    abort: null,      // tee: fungsi pembatal unduhan (di-set owner)
    readers: new Set(), // joiner aktif yang sedang membaca .part
    deferred: null,     // { promise, resolve } — Promise<meta|null> utk downloadInFlight
  };
}

// F4: dilepas oleh joiner — bila owner sudah pergi dan ini pembaca TERAKHIR,
// batalkan unduhan tee (tidak ada pendengar lagi = buang bandwidth).
function releaseReader(ctx, marker) {
  ctx.readers.delete(marker);
  if (ctx.kind === 'tee' && ctx.ownerGone && ctx.readers.size === 0 && !ctx.done && !ctx.failed) {
    try { ctx.abort && ctx.abort(); } catch {}
  }
}

function getActiveDownload(videoId) {
  const ctx = activeDownloads.get(videoId);
  if (!ctx || ctx.failed || ctx.done) return null;
  return ctx;
}

function finishDownloadCtx(ctx, meta) {
  ctx.done = true;
  if (ctx.deferred) ctx.deferred.resolve(meta || null);
  if (activeDownloads.get(ctx.videoId) === ctx) activeDownloads.delete(ctx.videoId);
}

function failDownloadCtx(ctx) {
  ctx.failed = true;
  if (ctx.deferred) ctx.deferred.resolve(null);
  if (activeDownloads.get(ctx.videoId) === ctx) activeDownloads.delete(ctx.videoId);
}

// Background download tertunda untuk permintaan Range non-zero (probe Safari bytes=0-1).
// Dibatalkan otomatis begitu /play penuh (tee) mulai — unduhan tunggal tetap terjaga.
function scheduleDelayedBackgroundCache(videoId, candidate) {
  initDiskCache();
  if (!videoId || !candidate?.url) return;
  if (diskIndex.has(videoId) || downloadInFlight.has(videoId) || activeDownloads.has(videoId)) return;
  if (pendingBgTimers.has(videoId)) return;
  const timer = setTimeout(() => {
    pendingBgTimers.delete(videoId);
    startBackgroundDiskCache(videoId, candidate);
  }, DELAYED_BG_MS);
  timer.unref?.();
  pendingBgTimers.set(videoId, { timer, candidate });
}

function cancelDelayedBackgroundCache(videoId) {
  const pending = pendingBgTimers.get(videoId);
  if (!pending) return;
  clearTimeout(pending.timer);
  pendingBgTimers.delete(videoId);
}

const sleepSyncMs = (ms) => new Promise((r) => setTimeout(r, ms));

/* Serve byte range dari file .part yang sedang tumbuh (joiner).
 * Menunggu byte tersedia dengan poll ringan; berhenti saat unduhan selesai. */
async function serveFromActiveDownload(req, res, ctx, rangeHeader) {
  noteCacheMiss(); // F5: dilayani dari unduhan aktif, bukan disk cache final
  const marker = Symbol('joiner');
  ctx.readers.add(marker);
  const waitStart = Date.now();

  // Tunggu file .part dibuat oleh owner (owner mungkin masih resolve/open upstream)
  while (!ctx.failed && !ctx.done && !fs.existsSync(ctx.partPath)) {
    if (Date.now() - waitStart > JOINER_FIRST_BYTE_TIMEOUT_MS) {
      releaseReader(ctx, marker);
      return sendJson(res, 502, { success: false, error: 'Unduhan audio masih disiapkan, coba lagi.' });
    }
    await sleepSyncMs(JOINER_POLL_MS);
  }
  if (ctx.failed && !ctx.done) {
    releaseReader(ctx, marker);
    return sendJson(res, 502, { success: false, error: 'Sumber audio gagal.' });
  }

  const total = ctx.expectedTotal || 0; // 0 = tidak diketahui
  let start = 0;
  let end = total > 0 ? total - 1 : Infinity; // open-ended bila total tak diketahui
  let isPartial = false;

  if (rangeHeader) {
    const m = /^bytes=(\d*)-(\d*)$/i.exec(String(rangeHeader).trim());
    if (!m) {
      releaseReader(ctx, marker);
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${total || '*'}`);
      return res.end();
    }
    if (m[1] === '' && m[2] !== '') {
      const suffix = parseInt(m[2], 10);
      start = Math.max(0, (total || 0) - suffix);
      end = total > 0 ? total - 1 : Infinity;
    } else {
      start = m[1] ? parseInt(m[1], 10) : 0;
      if (m[2]) end = parseInt(m[2], 10);
    }
    if (total > 0 && Number.isFinite(end) && end > total - 1) end = total - 1;
    if (!Number.isFinite(start) || start < 0 || (total > 0 && start >= total)) {
      releaseReader(ctx, marker);
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${total || '*'}`);
      return res.end();
    }
    isPartial = true;
  }

  res.statusCode = isPartial ? 206 : 200;
  if (isPartial) res.setHeader('Content-Range', `bytes ${start}-${end === Infinity ? total - 1 : end}/${total}`);
  res.setHeader('Content-Type', ctx.mimeType || 'audio/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('X-Audio-Cache', 'MISS');
  res.setHeader('Cache-Control', 'no-store');
  if (Number.isFinite(end)) res.setHeader('Content-Length', String(end - start + 1));

  if (req.method === 'HEAD') {
    releaseReader(ctx, marker);
    return res.end();
  }

  let clientGone = false;
  res.on('close', () => { clientGone = true; });

  let pos = start;
  try {
    while (pos <= end) {
      if (clientGone || res.destroyed) break;
      // Sumber byte: .part selama masih tumbuh, finalPath setelah rename atomik (done)
      let src = null;
      if (fs.existsSync(ctx.partPath)) src = ctx.partPath;
      else if (ctx.done && fs.existsSync(ctx.finalPath)) src = ctx.finalPath;
      let size = 0;
      if (src) {
        try { size = fs.statSync(src).size; } catch { size = 0; }
      }
      if (size > pos && (pos <= end)) {
        const segEnd = end === Infinity ? size - 1 : Math.min(end, size - 1);
        await new Promise((resolve) => {
          const rs = fs.createReadStream(src, { start: pos, end: segEnd });
          let settled = false;
          const finish = () => { if (!settled) { settled = true; resolve(); } };
          rs.on('error', finish);
          rs.on('close', finish);
          res.on('close', finish);
          rs.pipe(res, { end: false });
        });
        pos = segEnd + 1;
        continue;
      }
      // Byte belum tersedia
      if (ctx.done) {
        // Unduhan selesai tapi byte yang diminta tidak lengkap (truncated) — akhiri saja
        break;
      }
      if (ctx.failed) {
        break; // byte yang sudah terkirim tetap valid; browser akan retry
      }
      await sleepSyncMs(JOINER_POLL_MS);
    }
  } finally {
    releaseReader(ctx, marker);
  }
  if (!res.destroyed) res.end();
}

function startBackgroundDiskCache(videoId, candidate, opts) {
  // F2: opts.force = revalidasi — boleh menimpa entri disk yang sudah ada
  // (unduh ke .part, rename atomik, baru ganti meta). Tanpa force: single-flight biasa.
  const force = Boolean(opts && opts.force);
  initDiskCache();
  if (!videoId || !candidate?.url) return null;
  if (!force && diskIndex.has(videoId)) return Promise.resolve(diskIndex.get(videoId));
  if (downloadInFlight.has(videoId)) return downloadInFlight.get(videoId);

  const task = (async () => {
    const ext = extFromMime(candidate.mimeType);
    const finalPath = path.join(AUDIO_CACHE_DIR, `${videoId}.${ext}`);
    const partPath = `${finalPath}.${Date.now()}.part`;
    const metaPath = path.join(AUDIO_CACHE_DIR, `${videoId}.json`);
    // F4: daftar ke activeDownloads supaya request /play paraleh bisa dilayani
    // dari file .part yang sama (satu koneksi upstream untuk satu videoId).
    const ctx = makeDownloadCtx(videoId, ext, 'bg');
    ctx.partPath = partPath;
    ctx.mimeType = (candidate.mimeType || 'audio/mp4').split(';')[0].trim();
    activeDownloads.set(videoId, ctx);
    try {
      const upstream = await openUpstreamStream(candidate, '');
      if (!upstream || !upstream.body) {
        failDownloadCtx(ctx);
        return null;
      }

      const contentLength = Number(upstream.headers.get('content-length') || 0);
      if (contentLength > MAX_SINGLE_FILE_BYTES) {
        upstream.body.cancel().catch(() => {});
        failDownloadCtx(ctx);
        return null;
      }
      ctx.expectedTotal = contentLength;
      const ct = (upstream.headers.get('content-type') || candidate.mimeType || 'audio/mp4').split(';')[0].trim();
      ctx.mimeType = ct;

      const ws = fs.createWriteStream(partPath);
      let written = 0;
      const nodeReadable = Readable.fromWeb(upstream.body);
      nodeReadable.on('data', (chunk) => {
        written += chunk.length;
        if (written > MAX_SINGLE_FILE_BYTES) {
          nodeReadable.destroy(new Error('audio file exceeds cache limit'));
        }
      });

      await pipeline(nodeReadable, ws);

      const stat = fs.statSync(partPath);
      // Pastikan file utuh jika upstream mengirim Content-Length
      if (stat.size < 4096 || (contentLength > 0 && stat.size < contentLength * 0.98)) {
        try { fs.unlinkSync(partPath); } catch {}
        failDownloadCtx(ctx);
        return null;
      }

      fs.renameSync(partPath, finalPath);
      const now = Date.now();
      const meta = {
        id: videoId,
        ext,
        mimeType: ct,
        durationSeconds: Number(candidate.durationSeconds) || 0,
        size: stat.size,
        engine: candidate.engine || 'external',
        cachedAt: now,
        lastAccessed: now,
        etag: `"nm-${videoId}-${stat.size}"`,
      };
      fs.writeFileSync(metaPath, JSON.stringify(meta), 'utf8');

      const prev = diskIndex.get(videoId);
      if (prev) diskTotalBytes = Math.max(0, diskTotalBytes - (prev.size || 0));
      diskIndex.set(videoId, meta);
      diskTotalBytes += stat.size;
      pruneDiskCache();
      finishDownloadCtx(ctx, meta);
      return meta;
    } catch {
      try { if (fs.existsSync(partPath)) fs.unlinkSync(partPath); } catch {}
      failDownloadCtx(ctx);
      return null;
    } finally {
      if (downloadInFlight.get(videoId) === task) downloadInFlight.delete(videoId);
    }
  })();

  downloadInFlight.set(videoId, task);
  return task;
}

function serveDiskFile(req, res, meta) {
  noteCacheHit(); // F5
  const total = meta.size;
  const etag = meta.etag || `"nm-${meta.id}-${total}"`;
  const rangeHeader = req.headers.range;

  res.setHeader('Content-Type', meta.mimeType || 'audio/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  // Jangan kirim ETag pada Range 206 agar transisi MISS -> HIT di tengah lagu tidak memicu ETag mismatch di browser
  if (!rangeHeader) {
    res.setHeader('ETag', etag);
    if (req.headers['if-none-match'] === etag) {
      res.statusCode = 304;
      res.end();
      return;
    }
  }
  res.setHeader('X-Audio-Cache', 'HIT');
  res.setHeader('Cache-Control', 'public, max-age=86400');

  let start = 0;
  let end = total - 1;
  let isPartial = false;

  if (rangeHeader) {
    const m = /^bytes=(\d*)-(\d*)$/i.exec(String(rangeHeader).trim());
    if (!m) {
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${total}`);
      res.end();
      return;
    }
    const rawStart = m[1];
    const rawEnd = m[2];
    if (rawStart === '' && rawEnd !== '') {
      const suffix = parseInt(rawEnd, 10);
      start = Math.max(0, total - suffix);
      end = total - 1;
    } else {
      start = rawStart ? parseInt(rawStart, 10) : 0;
      end = rawEnd ? Math.min(total - 1, parseInt(rawEnd, 10)) : total - 1;
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${total}`);
      res.end();
      return;
    }
    isPartial = true;
  }

  const chunkSize = end - start + 1;
  res.statusCode = isPartial ? 206 : 200;
  if (isPartial) {
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
  }
  res.setHeader('Content-Length', String(chunkSize));

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  const rs = fs.createReadStream(meta.filePath, { start, end });
  rs.on('error', () => {
    if (!res.headersSent) res.statusCode = 500;
    res.end();
  });
  req.on('close', () => rs.destroy());
  rs.pipe(res);
}

/* ---------- Auth & Helpers ---------- */
function getMusicKey() {
  return String(process.env.MUSIC_API_KEY || '').trim();
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (!ba.length || ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function hasValidMusicKey(req, url) {
  const expected = getMusicKey();
  if (!expected) return false;
  const provided =
    req.headers['x-music-key'] ||
    req.headers['x-api-key'] ||
    url.searchParams.get('key') ||
    '';
  return safeEqual(String(provided).trim(), expected);
}

function makeSig(videoId, exp) {
  return crypto.createHmac('sha256', getMusicKey()).update(`${videoId}:${exp}`).digest('base64url');
}

function hasValidStreamSig(videoId, url) {
  const expected = getMusicKey();
  if (!expected) return false;
  const exp = Number(url.searchParams.get('exp'));
  const sig = url.searchParams.get('sig') || '';
  if (!Number.isFinite(exp) || exp < Date.now() || !sig) return false;
  return safeEqual(sig, makeSig(videoId, exp));
}

function extractVideoId(raw) {
  const s = String(raw || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

function setMusicCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'X-Music-Key, X-API-Key, Range, Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type, X-Audio-Cache');
}

function sendJson(res, status, obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', String(body.length));
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

function isPlaylistUrl(u) {
  return /\.m3u8(\?|$)/i.test(String(u || ''));
}

function isBadContentType(ct) {
  const s = String(ct || '').toLowerCase();
  return (
    s.startsWith('text/') ||
    s.startsWith('application/json') ||
    s.includes('mpegurl') ||
    s.includes('m3u8')
  );
}

function pickBestAudio(formats = []) {
  const playable = formats.filter(
    (f) => f && f.url && !isPlaylistUrl(f.url) && f.mimeType?.startsWith('audio/'),
  );
  if (!playable.length) return null;
  const mp4 = playable
    .filter((f) => f.mimeType.includes('audio/mp4'))
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
  const other = playable
    .filter((f) => !f.mimeType.includes('audio/mp4'))
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
  return mp4[0] || other[0] || null;
}

async function fetchInnerTubeClient(videoId, clientConfig, headers, ua, engineName) {
  const res = await fetch(YT_PLAYER_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': ua, ...headers },
    body: JSON.stringify({
      context: {
        client: clientConfig,
        user: { lockedSafetyMode: false },
        request: { useSsl: true },
      },
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
    }),
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`${engineName}: HTTP ${res.status}`);
  const data = await res.json();
  const status = data?.playabilityStatus?.status;
  if (status && status !== 'OK') {
    throw new Error(`${engineName}: ${data?.playabilityStatus?.reason || status}`);
  }
  const formats = [
    ...(data?.streamingData?.adaptiveFormats || []),
    ...(data?.streamingData?.formats || []),
  ];
  const best = pickBestAudio(formats);
  if (!best?.url) throw new Error(`${engineName}: no audio format`);
  return {
    engine: engineName,
    url: best.url,
    ua,
    mimeType: (best.mimeType || 'audio/mp4').split(';')[0].trim(),
    durationSeconds: Number(data?.videoDetails?.lengthSeconds) || 0,
  };
}

async function tryAndroidVr(videoId) {
  return fetchInnerTubeClient(
    videoId,
    {
      clientName: 'ANDROID_VR',
      clientVersion: VR_VERSION,
      deviceMake: 'Oculus',
      deviceModel: 'Quest 3',
      hl: 'en',
      gl: 'ID',
      userAgent: VR_UA,
      osName: 'Android',
      osVersion: '12L',
    },
    { 'X-YouTube-Client-Name': '28', 'X-YouTube-Client-Version': VR_VERSION },
    VR_UA,
    'innertube-vr',
  );
}

async function tryIos(videoId) {
  return fetchInnerTubeClient(
    videoId,
    {
      clientName: 'IOS',
      clientVersion: IOS_VERSION,
      deviceModel: 'iPhone16,2',
      hl: 'en',
      gl: 'ID',
      userAgent: IOS_UA,
      osName: 'iPhone',
      osVersion: '18.1.0.22B83',
    },
    { 'X-YouTube-Client-Name': '5', 'X-YouTube-Client-Version': IOS_VERSION },
    IOS_UA,
    'innertube-ios',
  );
}

function sanitizeHeaders(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    const lk = k.toLowerCase();
    if (!v || lk === 'host' || lk === 'content-length' || lk === 'range' || lk === 'connection') continue;
    out[k] = String(v);
  }
  return out;
}

let lastYtdlpDoneAt = 0;

async function tryYtDlp(videoId, signal) {
  if (signal?.aborted) throw new Error('yt-dlp: aborted');
  const args = [
    '-f', 'bestaudio[protocol^=http][protocol!*=m3u8][ext=m4a]/bestaudio[protocol^=http][protocol!*=m3u8]/bestaudio[ext=m4a]/bestaudio',
    '--print', '%(url)s\t%(ext)s\t%(duration)s',
    '--no-download',
    '--no-playlist',
    '--no-warnings',
    '--no-check-formats',
    '--no-cache-dir',
    '--socket-timeout', '8',
    '--extractor-args', 'youtube:player_client=android_vr,ios,web',
  ];
  if (fs.existsSync(YT_COOKIE_FILE)) {
    args.push('--cookies', YT_COOKIE_FILE);
  }
  args.push(`https://www.youtube.com/watch?v=${videoId}`);

  const ytdlpBin = String(process.env.YTDLP_BIN || 'yt-dlp').trim() || 'yt-dlp';
  const { stdout } = await ytdlpLimiter.run(async () => {
    if (signal?.aborted) throw new Error('yt-dlp: aborted');
    // Brief breather between back-to-back yt-dlp spawns so 1-vCPU container doesn't hit sustained 100%
    const sinceLast = Date.now() - lastYtdlpDoneAt;
    if (sinceLast < 350) {
      await new Promise((r) => setTimeout(r, 350 - sinceLast));
      if (signal?.aborted) throw new Error('yt-dlp: aborted');
    }
    const opts = {
      timeout: 15_000,
      maxBuffer: 512 * 1024,
      killSignal: 'SIGKILL',
      ...(signal ? { signal } : {}),
    };
    try {
      if (process.platform === 'linux') {
        try {
          return await execFileP('nice', ['-n', '15', ytdlpBin, ...args], opts);
        } catch (e) {
          if (e && e.code === 'ENOENT') {
            return await execFileP(ytdlpBin, args, opts);
          }
          throw e;
        }
      }
      return await execFileP(ytdlpBin, args, opts);
    } finally {
      lastYtdlpDoneAt = Date.now();
    }
  });

  const line = String(stdout || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .find((s) => s.startsWith('http'));
  if (!line) throw new Error('yt-dlp: no direct audio url');

  const [directUrl, rawExt = 'm4a', rawDur = '0'] = line.split('\t');
  if (!directUrl || isPlaylistUrl(directUrl) || directUrl.includes('.m3u8')) {
    throw new Error('yt-dlp: no direct audio url');
  }
  const ext = String(rawExt || 'm4a').toLowerCase();
  const mimeType = ext === 'webm' ? 'audio/webm' : ext === 'mp3' ? 'audio/mpeg' : 'audio/mp4';
  return {
    engine: 'yt-dlp',
    url: directUrl,
    ua: DESKTOP_UA,
    headers: {},
    mimeType,
    durationSeconds: Number(rawDur) || 0,
  };
}

/**
 * Timeout hanya untuk fase koneksi/header, lalu clearTimeout() begitu header diterima
 * agar streaming audio tidak pernah terputus di tengah lagu.
 */
async function openUpstreamStream(candidate, rangeHeader) {
  const headers = {
    ...(candidate.headers || {}),
    'User-Agent': candidate.ua,
    Accept: '*/*',
  };
  if (rangeHeader) headers.Range = rangeHeader;

  const ac = new AbortController();
  const connectTimer = setTimeout(() => ac.abort(new Error('upstream connect timeout')), CONNECT_TIMEOUT_MS);
  try {
    const res = await fetch(candidate.url, {
      headers,
      redirect: 'follow',
      signal: ac.signal,
    });
    clearTimeout(connectTimer);
    if (!res.ok && res.status !== 206) {
      res.body?.cancel().catch(() => {});
      return null;
    }
    const ct = res.headers.get('content-type') || '';
    if (isBadContentType(ct)) {
      res.body?.cancel().catch(() => {});
      return null;
    }
    return res;
  } catch {
    clearTimeout(connectTimer);
    return null;
  }
}

async function resolveVerifiedAudioUncached(videoId, rangeHeader = 'bytes=0-1023', signal = null) {
  const errors = [];

  try {
    return await Promise.any(
      [tryAndroidVr, tryIos].map(async (engineFn) => {
        const candidate = await engineFn(videoId);
        const upstream = await openUpstreamStream(candidate, rangeHeader);
        if (!upstream) throw new Error(`${candidate.engine}: upstream rejected`);
        return { candidate, upstream };
      }),
    );
  } catch (agg) {
    if (Array.isArray(agg?.errors)) {
      for (const err of agg.errors) errors.push(err?.message || 'innertube failed');
    } else {
      errors.push(agg?.message || 'innertube failed');
    }
  }

  // Tier 2: Pure-JS fallback (SnapYT v3 -> SSYouTube v2) — jalan di Pterodactyl tanpa yt-dlp
  const jsFallbacks = [
    async () => {
      const { downloadV3 } = await import('../scrapers/downloader-v3.js');
      const res = await downloadV3(videoId, { type: 'audio', quality: null });
      const url = res?.download?.url || res?.download?.tunnel;
      if (!url) throw new Error('snapyt-v3: no url');
      return {
        engine: 'snapyt-v3',
        url,
        ua: DESKTOP_UA,
        mimeType: (res.download?.contentType || 'audio/mpeg').split(';')[0].trim(),
        durationSeconds: Number(res.durationSeconds) || 0,
      };
    },
    async () => {
      const { downloadV2 } = await import('../scrapers/downloader-v2.js');
      const res = await downloadV2(videoId, { type: 'audio', quality: null });
      const url = res?.download?.url || res?.download?.tunnel;
      if (!url) throw new Error('ssyoutube-v2: no url');
      return {
        engine: 'ssyoutube-v2',
        url,
        ua: DESKTOP_UA,
        mimeType: (res.download?.contentType || 'audio/mpeg').split(';')[0].trim(),
        durationSeconds: Number(res.durationSeconds) || 0,
      };
    },
    async () => {
      const { downloadV1 } = await import('../scrapers/downloader-v1.js');
      const res = await downloadV1(videoId, { type: 'audio', quality: null });
      const url = res?.download?.url;
      if (!url) throw new Error('ytdl-v1: no url');
      return {
        engine: 'ytdl-v1',
        url,
        ua: DESKTOP_UA,
        mimeType: (res.download?.contentType || 'audio/mp4').split(';')[0].trim(),
        durationSeconds: Number(res.durationSeconds) || 0,
      };
    },
  ];

  for (const fn of jsFallbacks) {
    if (signal?.aborted) throw new Error('Permintaan dibatalkan (lagu dilewati).');
    try {
      const candidate = await fn();
      if (signal?.aborted) throw new Error('Permintaan dibatalkan (lagu dilewati).');
      const upstream = await openUpstreamStream(candidate, rangeHeader);
      if (upstream) return { candidate, upstream };
      errors.push(`${candidate.engine}: upstream rejected`);
    } catch (e) {
      if (signal?.aborted) throw e;
      errors.push(e?.message || 'js-fallback failed');
    }
  }

  // Tier 3: Opsional yt-dlp ringan jika terpasang di server/container
  if (signal?.aborted) throw new Error('Permintaan dibatalkan (lagu dilewati).');
  try {
    const candidate = await tryYtDlp(videoId, signal);
    if (signal?.aborted) throw new Error('Permintaan dibatalkan (lagu dilewati).');
    const upstream = await openUpstreamStream(candidate, rangeHeader);
    if (upstream) return { candidate, upstream };
    errors.push('yt-dlp: upstream rejected');
  } catch (e) {
    errors.push(e?.message || 'yt-dlp failed');
  }

  throw new Error(`Semua sumber audio gagal (${errors.slice(0, 3).join('; ')})`);
}

async function resolveAndCacheCandidate(videoId) {
  const pending = resolveInFlight.get(videoId);
  if (pending) return pending;

  const task = (async () => {
    const resolved = await resolveVerifiedAudioUncached(videoId, 'bytes=0-1023');
    resolved.upstream.body?.cancel().catch(() => {});
    setCached(videoId, resolved.candidate);
    return resolved.candidate;
  })().finally(() => {
    if (resolveInFlight.get(videoId) === task) resolveInFlight.delete(videoId);
  });

  resolveInFlight.set(videoId, task);
  return task;
}

/* F2: revalidasi stale-while-revalidate — single-flight per videoId.
 * Serve file lama terus (oleh pemanggil), resolve ulang + unduh file baru di background,
 * file lama baru tertimpa SETELAH unduhan baru valid (.part -> rename atomik).
 * Gagal revalidate (mis. YouTube throttle) = file lama tetap dipakai, tidak ada downtime. */
const revalidateInFlight = new Map(); // videoId -> Promise<void>

function revalidateDiskEntry(videoId) {
  if (!videoId) return null;
  if (revalidateInFlight.has(videoId)) return revalidateInFlight.get(videoId);
  const task = (async () => {
    try {
      const candidate = await resolveAndCacheCandidate(videoId); // resolve segar (candidateCache sudah dibersihkan pemanggil)
      await startBackgroundDiskCache(videoId, candidate, { force: true });
    } catch (e) {
      console.warn(`[music-stream] revalidate ${videoId} gagal: ${e?.message || e} (file lama tetap dipakai)`);
    }
  })().finally(() => {
    if (revalidateInFlight.get(videoId) === task) revalidateInFlight.delete(videoId);
  });
  revalidateInFlight.set(videoId, task);
  return task;
}

function getCached(videoId) {
  const hit = candidateCache.get(videoId);
  if (!hit) return null;
  if (hit.exp <= Date.now()) {
    candidateCache.delete(videoId);
    return null;
  }
  return hit.candidate;
}

function setCached(videoId, candidate) {
  if (candidateCache.size > 500) {
    const oldest = candidateCache.keys().next().value;
    if (oldest) candidateCache.delete(oldest);
  }
  candidateCache.set(videoId, { candidate, exp: Date.now() + STREAM_TTL_MS });
}

/* F5: snapshot statistik untuk /api/music/health (tanpa I/O berat). */
export function getAudioCacheStats() {
  const total = audioCacheStats.hit + audioCacheStats.miss;
  return {
    hit: audioCacheStats.hit,
    miss: audioCacheStats.miss,
    total,
    hitRatioPct: total ? Math.round((audioCacheStats.hit * 100) / total) : null,
    diskEntries: diskInitialized ? diskIndex.size : null,
    diskBytes: diskInitialized ? diskTotalBytes : null,
    activeDownloads: activeDownloads.size,
  };
}

export async function handleMusicRoute(req, res, url) {
  setMusicCors(res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { success: false, error: 'Method not allowed.' });
  }
  if (!getMusicKey()) {
    return sendJson(res, 500, { success: false, error: 'Server is missing MUSIC_API_KEY.' });
  }
  const pathname = url.pathname;
  const videoId = extractVideoId(url.searchParams.get('id') || url.searchParams.get('v'));
  if (!videoId) {
    return sendJson(res, 400, { success: false, error: 'ID lagu tidak valid.' });
  }
  const refresh = url.searchParams.get('refresh') === '1';

  // 1) GET /api/music/audio -> cek cache disk VPS dulu (<5ms), kalau belum ada resolve + cache ke disk di background
  if (pathname === '/api/music/audio') {
    if (!hasValidMusicKey(req, url)) {
      return sendJson(res, 401, { success: false, error: 'Invalid or missing MUSIC_API_KEY.' });
    }
    try {
      if (refresh) {
        candidateCache.delete(videoId);
        // F2 (stale-while-revalidate): JANGAN hapus entri disk di depan.
        // File lama tetap dilayani; re-resolve + unduhan baru jalan di background,
        // file hanya diganti setelah unduhan baru tervalidasi (rename atomik .part).
        if (diskIndex.has(videoId)) revalidateDiskEntry(videoId);
      }

      const diskHit = getDiskCached(videoId);
      if (diskHit) {
        const exp = Date.now() + SIG_TTL_MS;
        const sig = makeSig(videoId, exp);
        const streamUrl = `${originOf(req)}/api/music/play?id=${encodeURIComponent(videoId)}&exp=${exp}&sig=${encodeURIComponent(sig)}`;
        return sendJson(res, 200, {
          success: true,
          cached: true,
          track: {
            id: videoId,
            engine: 'disk-cache',
            mimeType: diskHit.mimeType,
            durationSeconds: diskHit.durationSeconds,
            size: diskHit.size,
            cached: true,
            streamUrl,
            proxyUrl: streamUrl,
          },
        });
      }

      let candidate = getCached(videoId);
      if (!candidate) {
        candidate = await resolveAndCacheCandidate(videoId);
      }

      const exp = Date.now() + SIG_TTL_MS;
      const sig = makeSig(videoId, exp);
      const streamUrl = `${originOf(req)}/api/music/play?id=${encodeURIComponent(videoId)}&exp=${exp}&sig=${encodeURIComponent(sig)}`;
      return sendJson(res, 200, {
        success: true,
        cached: false,
        track: {
          id: videoId,
          engine: candidate.engine,
          mimeType: candidate.mimeType,
          durationSeconds: candidate.durationSeconds,
          cached: false,
          streamUrl,
          proxyUrl: streamUrl,
        },
      });
    } catch (e) {
      return sendJson(res, 502, { success: false, error: e?.message || 'Gagal resolve audio.' });
    }
  }

  // 2) GET /api/music/play -> serve langsung dari disk VPS jika sudah ter-cache (Range 206 instan),
  //    kalau belum: stream langsung dari upstream sambil cache ke disk di background
  if (pathname === '/api/music/play') {
    if (!hasValidMusicKey(req, url) && !hasValidStreamSig(videoId, url)) {
      return sendJson(res, 401, { success: false, error: 'Invalid or expired stream token.' });
    }
    try {
      if (refresh) {
        candidateCache.delete(videoId);
        // F2 (stale-while-revalidate): sama seperti /audio — layani file lama,
        // revalidasi di background, tanpa menghapus disk cache di depan.
        if (diskIndex.has(videoId)) revalidateDiskEntry(videoId);
      }

      const diskHit = getDiskCached(videoId);
      if (diskHit) {
        return serveDiskFile(req, res, diskHit);
      }

      const range = req.headers.range || '';
      const isFullFromZero = !range || /^bytes=0-\s*$/i.test(range);

      // F4: unduhan aktif (tee/background) untuk videoId ini sudah berjalan?
      // Joiner dilayani dari file .part yang tumbuh — TIDAK membuka koneksi upstream kedua.
      const activeDl = getActiveDownload(videoId);
      if (activeDl) {
        return serveFromActiveDownload(req, res, activeDl, range);
      }

      // F4: daftar "niat tee" SEBELUM await pertama (sinkron) supaya request paralel
      // (user ke-2 memutar lagu dingin yang sama) bergabung ke file yang sama.
      let teeCtx = null;
      if (isFullFromZero && req.method === 'GET' && !downloadInFlight.has(videoId)) {
        teeCtx = makeDownloadCtx(videoId, extFromMime(getCached(videoId)?.mimeType), 'tee');
        activeDownloads.set(videoId, teeCtx);
        cancelDelayedBackgroundCache(videoId); // probe Range non-zero sebelumnya -> tee ini yang mengunduh
      }

      let candidate = getCached(videoId);
      let upstream = null;
      const reqAbort = new AbortController();
      const onReqClose = () => {
        if (!res.writableEnded) reqAbort.abort();
      };
      req.once('close', onReqClose);

      try {
        if (candidate) {
          upstream = await openUpstreamStream(candidate, range);
          if (!upstream) {
            candidateCache.delete(videoId);
            candidate = null;
          }
        }
        if (!upstream) {
          if (reqAbort.signal.aborted) throw new Error('Klien memutus koneksi.');
          candidate = await resolveAndCacheCandidate(videoId);
          upstream = await openUpstreamStream(candidate, range);
          if (!upstream) {
            if (reqAbort.signal.aborted) throw new Error('Klien memutus koneksi.');
            candidateCache.delete(videoId);
            const resolved = await resolveVerifiedAudioUncached(videoId, range, reqAbort.signal);
            candidate = resolved.candidate;
            upstream = resolved.upstream;
            setCached(videoId, candidate);
          }
        }
      } catch (e) {
        if (teeCtx) failDownloadCtx(teeCtx);
        throw e;
      } finally {
        req.off('close', onReqClose);
      }

      // Setelah candidate diketahui, pastikan path .part memakai ext yang benar
      if (teeCtx) {
        const realExt = extFromMime(candidate.mimeType);
        if (realExt !== teeCtx.ext) {
          teeCtx.ext = realExt;
          teeCtx.finalPath = path.join(AUDIO_CACHE_DIR, `${videoId}.${realExt}`);
          teeCtx.partPath = `${teeCtx.finalPath}.tee-${Date.now()}.part`;
        }
        teeCtx.mimeType = (candidate.mimeType || 'audio/mp4').split(';')[0].trim();
      }

      const expectedTotal = Number(upstream.headers.get('content-length') || 0);
      const canTeeToDisk =
        Boolean(teeCtx) &&
        Boolean(upstream.body) &&
        (expectedTotal === 0 || expectedTotal <= MAX_SINGLE_FILE_BYTES);

      res.statusCode = upstream.status;
      for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        const val = upstream.headers.get(h);
        if (val) res.setHeader(h, val);
      }
      if (!res.getHeader('content-type') && candidate.mimeType) {
        res.setHeader('content-type', candidate.mimeType);
      }
      if (!res.getHeader('accept-ranges')) res.setHeader('accept-ranges', 'bytes');
      res.setHeader('X-Audio-Cache', 'MISS');
      res.setHeader('Cache-Control', 'no-store');

      if (req.method === 'HEAD' || !upstream.body) {
        if (teeCtx) failDownloadCtx(teeCtx); // tidak ada body untuk di-tee
        upstream.body?.cancel().catch(() => {});
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstream.body);
      noteCacheMiss(); // F5: cold serve (tee atau serve-only)

      if (canTeeToDisk) {
        initDiskCache();
        teeCtx.expectedTotal = expectedTotal;
        const upstreamCt = (upstream.headers.get('content-type') || '').split(';')[0].trim();
        if (upstreamCt) teeCtx.mimeType = upstreamCt;
        const finalPath = teeCtx.finalPath;
        const partPath = teeCtx.partPath;
        const metaPath = teeCtx.metaPath;
        let teeWs = null;
        let teeBytes = 0;
        let teeAborted = false;
        try {
          teeWs = fs.createWriteStream(partPath);
          teeWs.on('error', () => {
            teeAborted = true;
            try { fs.unlinkSync(partPath); } catch {}
          });
        } catch {
          teeAborted = true;
        }

        const cleanupPart = () => {
          teeAborted = true;
          try { teeWs?.destroy(); } catch {}
          try { if (fs.existsSync(partPath)) fs.unlinkSync(partPath); } catch {}
          failDownloadCtx(teeCtx);
        };

        nodeStream.on('error', () => {
          cleanupPart();
          if (!res.headersSent) res.statusCode = 502;
          if (!resGone) res.end();
        });

        // F4: pump MANUAL (bukan .pipe) — .pipe() meng-unpipe & menghentikan stream
        // ketika response klien putus (premature close), yang ikut mematikan unduhan
        // ke disk padahal masih ada joiner membaca .part. Dengan pump manual, saat
        // owner putus kita hanya berhenti menulis ke res; unduhan disk tetap jalan.
        res.on('error', () => {});
        let resGone = false;
        // F4: owner putus: hanya berhenti menulis ke res; unduhan disk lanjut
        // SELAMA masih ada joiner. Begitu joiner terakhir pergi (releaseReader),
        // unduhan tee dibatalkan supaya bandwidth tidak terbuang.
        teeCtx.ownerGone = false;
        const abortTee = () => {
          if (!res.writableEnded) cleanupPart();
          nodeStream.destroy();
          upstream.body?.cancel().catch(() => {});
        };
        teeCtx.abort = abortTee;
        res.on('close', () => {
          if (resGone) return;
          resGone = true;
          teeCtx.ownerGone = true;
          nodeStream.resume(); // lepas backpressure supaya unduhan disk bisa lanjut
          if (teeCtx.readers.size === 0) abortTee();
        });

        nodeStream.on('data', (chunk) => {
          if (teeAborted || !teeWs) return;
          teeBytes += chunk.length;
          if (teeBytes > MAX_SINGLE_FILE_BYTES) {
            cleanupPart();
            return;
          }
          teeWs.write(chunk);
          if (!resGone) {
            if (!res.write(chunk)) {
              nodeStream.pause();
              res.once('drain', () => nodeStream.resume());
            }
          }
        });

        nodeStream.on('end', () => {
          if (teeAborted || !teeWs) return;
          if (!resGone) res.end();
          teeWs.end(() => {
            try {
              const stat = fs.statSync(partPath);
              if (stat.size >= 4096 && (expectedTotal === 0 || stat.size >= expectedTotal * 0.98)) {
                fs.renameSync(partPath, finalPath);
                const now = Date.now();
                const ct = (upstream.headers.get('content-type') || candidate.mimeType || 'audio/mp4').split(';')[0].trim();
                const meta = {
                  id: videoId,
                  ext: teeCtx.ext,
                  mimeType: ct,
                  durationSeconds: Number(candidate.durationSeconds) || 0,
                  size: stat.size,
                  engine: candidate.engine || 'external',
                  cachedAt: now,
                  lastAccessed: now,
                  etag: `"nm-${videoId}-${stat.size}"`,
                };
                fs.writeFileSync(metaPath, JSON.stringify(meta), 'utf8');
                const prev = diskIndex.get(videoId);
                if (prev) diskTotalBytes = Math.max(0, diskTotalBytes - (prev.size || 0));
                diskIndex.set(videoId, meta);
                diskTotalBytes += stat.size;
                pruneDiskCache();
                finishDownloadCtx(teeCtx, meta);
              } else {
                fs.unlinkSync(partPath);
                failDownloadCtx(teeCtx);
              }
            } catch {
              try { if (fs.existsSync(partPath)) fs.unlinkSync(partPath); } catch {}
              failDownloadCtx(teeCtx);
            }
          });
        });
      } else {
        if (teeCtx) {
          // File terlalu besar untuk disk cache (>45MB): batal niat tee, serve-only
          failDownloadCtx(teeCtx);
        }
        if (!isFullFromZero) {
          // F4: Range non-zero (mis. probe Safari bytes=0-1) — TUNDA background
          // download 50s; otomatis batal bila /play penuh (tee) datang duluan.
          scheduleDelayedBackgroundCache(videoId, candidate);
        }
        nodeStream.on('error', () => {
          if (!res.headersSent) res.statusCode = 502;
          res.end();
        });
        req.on('close', () => {
          nodeStream.destroy();
          upstream.body?.cancel().catch(() => {});
        });
        nodeStream.pipe(res);
      }
    } catch (e) {
      if (!res.headersSent) {
        return sendJson(res, 502, { success: false, error: e?.message || 'Gagal streaming audio.' });
      }
      res.end();
    }
  }
}
