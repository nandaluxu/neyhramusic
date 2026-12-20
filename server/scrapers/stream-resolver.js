/* 5-tier bulletproof audio stream resolver:
   Fast parallel tier:
     1a. InnerTube ANDROID_VR (Kuro / VR client, bypasses most web/iOS blocks)
     1b. InnerTube IOS (with matching IOS User-Agent)
   Fallback sequential tier:
     2. simpel-ytapi downloader-v1 (@distube/ytdl-core)
     3. simpel-ytapi downloader-v3 (SnapYT)
     4. simpel-ytapi downloader-v2 (SSYouTube)
*/
import { httpJson, HttpError, BROWSERS } from '../lib/http.js';
/* Downloader fallback (ytdl-core dkk) berat saat di-load: di-import malas (lazy) supaya cold start Vercel
   tidak membayar biayanya; baru dimuat saat tier fallback benar-benar dipakai. */
const lazy = (loader) => {
  let p = null;
  return () => (p ||= loader());
};
const loadV1 = lazy(() => import('./downloader-v1.js'));
const loadV2 = lazy(() => import('./downloader-v2.js'));
const loadV3 = lazy(() => import('./downloader-v3.js'));

const YT_PLAYER_API = 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false';
const IOS_VERSION = '21.03.38';
const IOS_UA = 'com.google.ios.youtube/21.03.38 (iPhone16,2; U; CPU iOS 18_1_0 like Mac OS X;)';
const VR_VERSION = '1.61.48';
const VR_UA = BROWSERS.UA_VR;

function pickBestAudio(formats = []) {
  const playable = formats.filter((f) => f && f.url && f.mimeType?.startsWith('audio/'));
  if (!playable.length) return null;
  /* Prefer mp4/m4a (universal browser support) or opus/webm sorted by bitrate */
  const mp4 = playable.filter((f) => f.mimeType.includes('audio/mp4')).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
  const other = playable.filter((f) => !f.mimeType.includes('audio/mp4')).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
  return mp4[0] || other[0] || null;
}

async function fetchInnerTubeClient(videoId, clientConfig, headers, ua, engineName) {
  const data = await httpJson(YT_PLAYER_API, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': ua,
      ...headers
    },
    body: JSON.stringify({
      context: {
        client: clientConfig,
        user: { lockedSafetyMode: false },
        request: { useSsl: true }
      },
      videoId,
      contentCheckOk: true,
      racyCheckOk: true
    }),
    timeout: 6000,
    tag: engineName
  });

  const status = data?.playabilityStatus?.status;
  if (status && status !== 'OK') {
    throw new Error(`${engineName}: ${data?.playabilityStatus?.reason || status}`);
  }
  const formats = [
    ...(data?.streamingData?.adaptiveFormats || []),
    ...(data?.streamingData?.formats || [])
  ];
  const best = pickBestAudio(formats);
  if (!best?.url) throw new Error(`${engineName}: no audio format`);
  return {
    engine: engineName,
    url: best.url,
    ua,
    mimeType: (best.mimeType || 'audio/mp4').split(';')[0].trim(),
    durationSeconds: Number(data?.videoDetails?.lengthSeconds) || 0
  };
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
      osVersion: '18.1.0.22B83'
    },
    { 'X-YouTube-Client-Name': '5', 'X-YouTube-Client-Version': IOS_VERSION },
    IOS_UA,
    'innertube-ios'
  );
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
      osVersion: '12L'
    },
    { 'X-YouTube-Client-Name': '28', 'X-YouTube-Client-Version': VR_VERSION },
    VR_UA,
    'innertube-vr'
  );
}

async function tryV1(videoId) {
  const { downloadV1 } = await loadV1();
  const res = await downloadV1(videoId, { type: 'audio', quality: null });
  const url = res?.download?.url;
  if (!url) throw new Error('v1: no url');
  return {
    engine: 'ytdl-v1',
    url,
    ua: BROWSERS.UA_DESKTOP,
    mimeType: (res.download?.contentType || 'audio/mp4').split(';')[0].trim(),
    durationSeconds: Number(res.durationSeconds) || 0
  };
}

async function tryV2(videoId) {
  const { downloadV2 } = await loadV2();
  const res = await downloadV2(videoId, { type: 'audio', quality: null });
  const url = res?.download?.url || res?.download?.tunnel;
  if (!url) throw new Error('v2: no url');
  return {
    engine: 'ssyoutube-v2',
    url,
    ua: BROWSERS.UA_DESKTOP,
    mimeType: (res.download?.contentType || 'audio/mpeg').split(';')[0].trim(),
    durationSeconds: Number(res.durationSeconds) || 0
  };
}

async function tryV3(videoId) {
  const { downloadV3 } = await loadV3();
  const res = await downloadV3(videoId, { type: 'audio', quality: null });
  const url = res?.download?.url || res?.download?.tunnel;
  if (!url) throw new Error('v3: no url');
  return {
    engine: 'snapyt-v3',
    url,
    ua: BROWSERS.UA_DESKTOP,
    mimeType: (res.download?.contentType || 'audio/mpeg').split(';')[0].trim(),
    durationSeconds: Number(res.durationSeconds) || 0
  };
}

const FAST_ENGINES = [tryAndroidVr, tryIos];
const FALLBACK_ENGINES = [tryV1, tryV3, tryV2];

/* Probe that the resolved URL actually returns 200/206 audio bytes (not 403/HTML) */
async function openUpstreamStream(candidate, rangeHeader, timeoutMs = 8000) {
  const headers = { 'User-Agent': candidate.ua };
  if (rangeHeader) headers.Range = rangeHeader;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(candidate.url, { headers, redirect: 'follow', signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok && res.status !== 206) {
      res.body?.cancel().catch(() => {});
      return null;
    }
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.startsWith('text/html') || ct.startsWith('application/json')) {
      res.body?.cancel().catch(() => {});
      return null;
    }
    return res;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

export async function resolveVerifiedAudio(videoId, rangeHeader = 'bytes=0-1023', opts = {}) {
  // F3: deadline absolut per-request. Stage 2 berhenti mencoba engine berikutnya
  // kalau sisa waktu sudah habis, supaya respons (sukses/gagal) tetap sempat
  // dikirim sebelum maxDuration Vercel 30s.
  const deadlineAt = Number(opts && opts.deadlineAt) || 0;
  const remainingMs = () => (deadlineAt ? Math.max(0, deadlineAt - Date.now()) : Infinity);
  const errors = [];

  /* Stage 1: Race fast InnerTube clients in parallel, cancelling any losing stream cleanly */
  let settledWinner = false;
  try {
    const winner = await Promise.any(
      FAST_ENGINES.map(async (engineFn) => {
        const candidate = await engineFn(videoId);
        const upstream = await openUpstreamStream(candidate, rangeHeader, 7000);
        if (!upstream) {
          throw new Error(`${candidate.engine}: upstream rejected stream`);
        }
        if (settledWinner) {
          upstream.body?.cancel().catch(() => {});
          throw new Error('superseded');
        }
        settledWinner = true;
        return { candidate, upstream };
      })
    );
    return winner;
  } catch (aggErr) {
    const list = aggErr?.errors || [aggErr];
    for (const e of list) {
      if (e?.message && e.message !== 'superseded') errors.push(e.message);
    }
  }

  /* Stage 2: Sequential fallback downloaders — diikat sisa anggaran waktu */
  for (const engineFn of FALLBACK_ENGINES) {
    if (remainingMs() < 1500) {
      throw new HttpError(
        `Semua sumber audio gagal / batas waktu habis (${errors.slice(0, 3).join('; ')})`,
        502
      );
    }
    try {
      const candidate = await engineFn(videoId);
      const upstream = await openUpstreamStream(candidate, rangeHeader, Math.min(9000, remainingMs()));
      if (upstream) {
        return { candidate, upstream };
      }
      errors.push(`${candidate.engine}: upstream rejected stream`);
    } catch (err) {
      errors.push(err.message || 'engine failed');
    }
  }

  throw new HttpError(`Semua sumber audio gagal (${errors.slice(0, 3).join('; ')})`, 502);
}

export async function fetchFromCachedCandidate(candidate, rangeHeader) {
  return openUpstreamStream(candidate, rangeHeader, 8000);
}
