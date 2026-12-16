/* Verified-only human + AI readable lyric cue-sheet generator (.md, format neyhra-cue-v1) */
import { groupSyllableWords, ensureParensText } from './lyrics.js';
import { getTrackMeta } from './draw.js';
import { fmtTime } from './color.js';

export const CURVE_PRESETS = [
  { name: 'snappy', value: '0.20, 0.90, 0.22, 1.00', feel: 'Masuk cepat, berhenti rapi (cocok UI & kartu)' },
  { name: 'am-inout', value: '0.78, 0.00, 0.27, 1.00', feel: 'Lambat-cepat-lambat tajam, puncak di tengah' },
  { name: 'whip', value: '0.68, 0.00, 0.28, 1.00', feel: 'Tarikan cepat agresif (cocok beat cepat / cut)' },
  { name: 'smooth', value: '0.42, 0.00, 0.498, 1.00', feel: 'Halus mengalir (cocok bagian pelan / tahan nada)' },
  { name: 'ease-out', value: '0.16, 1.00, 0.30, 1.00', feel: 'Melesat di awal, sangat lembut saat mendarat' },
  { name: 'ease-in', value: '0.68, 0.00, 0.92, 0.65', feel: 'Mulai pelan, ngebut saat keluar layar' },
  { name: 'ease-in-out', value: '0.76, 0.00, 0.24, 1.00', feel: 'S-curve seimbang dengan hentakan di tengah' },
  { name: 'overshoot', value: '0.22, 1.18, 0.36, 1.00', feel: 'Sedikit memantul melewati target lalu balik' },
  { name: 'spring', value: 'stiffness:240, damping:22', feel: 'Pegas alami (angka bisa diubah)' },
  { name: 'linear', value: '0.00, 0.00, 1.00, 1.00', feel: 'Kecepatan rata tanpa percepatan' }
];

const HOLD_THRESHOLD_SEC = 0.65;
const GAP_BREAK_SEC = 1.5;

const pad2 = (n) => String(Math.max(0, Math.floor(n))).padStart(2, '0');
const toMs = (sec) => (Number.isFinite(sec) ? Math.max(0, Math.round(sec * 1000)) : null);

function fmtTs(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '--:--.--';
  const totalCs = Math.round(sec * 100);
  const cs = totalCs % 100;
  const totalS = Math.floor(totalCs / 100);
  const s = totalS % 60;
  const m = Math.floor(totalS / 60);
  return `${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
}

function fmtSec(sec) {
  return Number.isFinite(sec) ? sec.toFixed(2) : '--';
}

function classifyPace(wordCount, dur) {
  if (!Number.isFinite(dur) || dur <= 0.05 || wordCount <= 0) return { wps: 0, label: 'sedang' };
  const wps = wordCount / dur;
  if (wps >= 3.2 || (dur <= 1.2 && wordCount >= 2)) return { wps, label: 'cepat' };
  if (wps <= 1.4 && dur >= 2.2) return { wps, label: 'lambat' };
  return { wps, label: 'sedang' };
}

function formatWordTimeline(grouped) {
  if (!grouped.length) return '';
  return grouped.map((wd, idx) => {
    const ws = Number.isFinite(wd.startSec) ? wd.startSec : NaN;
    const we = Number.isFinite(wd.endSec) ? wd.endSec : ws;
    const wDur = Number.isFinite(ws) && Number.isFinite(we) ? Math.max(0, we - ws) : NaN;
    const holdTag = Number.isFinite(wDur) && wDur >= HOLD_THRESHOLD_SEC ? ', tahan' : '';
    const durTag = Number.isFinite(wDur) ? ` (${wDur.toFixed(2)}s${holdTag})` : '';
    if (Array.isArray(wd.syllables) && wd.syllables.length >= 2) {
      const sylStr = wd.syllables
        .map((sy) => `\`${fmtSec(sy.startSec)}\`${String(sy.text || '').trim()}`)
        .join('-');
      return `[${idx + 1}] ${sylStr}${durTag}`;
    }
    return `[${idx + 1}] \`${fmtSec(ws)}\` ${String(wd.text || '').trim()}${durTag}`;
  }).join(' | ');
}

function packRawWords(words) {
  if (!Array.isArray(words) || !words.length) return undefined;
  return words.map((w) => [
    String(w?.text ?? ''),
    toMs(w?.startSec) ?? 0,
    toMs(w?.endSec) ?? (toMs(w?.startSec) ?? 0),
    w?.part ? 1 : 0
  ]);
}

function safeJsonLine(obj) {
  return JSON.stringify(obj).replace(/```/g, '\\u0060\\u0060\\u0060');
}

export function getCueSheetFilename(track) {
  const meta = getTrackMeta(track);
  const slug = meta.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'lagu';
  return `neyhra-skrip-${slug}.md`;
}

export function buildLyricCueSheet({
  track = {},
  items = [],
  synced = false,
  wordSynced = false,
  selectedIndices = []
} = {}) {
  const meta = getTrackMeta(track);
  const list = Array.isArray(items) ? items : [];
  const selectedSet = new Set(Array.isArray(selectedIndices) ? selectedIndices : []);
  const padIdx = (i) => String(i + 1).padStart(list.length >= 100 ? 3 : 2, '0');

  let anySyllables = false;
  let anyWords = false;
  let anyTimed = false;

  const analyzed = list.map((it, i) => {
    const rawWords = Array.isArray(it?.words) && it.words.length ? it.words : [];
    const grouped = rawWords.length ? groupSyllableWords(rawWords, { uppercase: false, refText: String(it?.text || '') }) : [];
    if (rawWords.length) anyWords = true;
    if (grouped.some((w) => Array.isArray(w.syllables) && w.syllables.length >= 2)) anySyllables = true;

    const firstW = rawWords[0];
    const lastW = rawWords[rawWords.length - 1];
    const startSec = Number.isFinite(it?.startSec) ? it.startSec : (Number.isFinite(firstW?.startSec) ? firstW.startSec : NaN);
    const endSec = Number.isFinite(it?.endSec) ? it.endSec : (Number.isFinite(lastW?.endSec) ? lastW.endSec : NaN);
    if (Number.isFinite(startSec)) anyTimed = true;
    const dur = Number.isFinite(startSec) && Number.isFinite(endSec) ? Math.max(0, endSec - startSec) : NaN;

    const text = String(it?.text || '').trim();
    const bgText = String(it?.bgText || '').trim();
    const bgWords = Array.isArray(it?.bgWords) && it.bgWords.length ? it.bgWords : [];
    const wordCount = grouped.length || (text ? text.split(/\s+/).filter(Boolean).length : 0);
    const pace = classifyPace(wordCount, dur);

    let holdMax = 0;
    for (const wd of grouped) {
      if (Number.isFinite(wd.startSec) && Number.isFinite(wd.endSec)) {
        holdMax = Math.max(holdMax, wd.endSec - wd.startSec);
      }
    }

    return { i, it, text, bgText, bgWords, rawWords, grouped, startSec, endSec, dur, wordCount, pace, holdMax };
  });

  const timingMode = anySyllables
    ? 'per-suku-kata'
    : ((wordSynced || anyWords) ? 'per-kata' : ((synced || anyTimed) ? 'per-baris' : 'tanpa-waktu'));

  // Compute global pacing stats for future cross-song rule generalization
  const durs = analyzed.map((a) => a.dur).filter((d) => Number.isFinite(d) && d > 0);
  const gaps = [];
  const longGapLines = [];
  const bgLines = [];
  const holdLines = [];
  const paceCounts = { lambat: 0, sedang: 0, cepat: 0 };

  for (let i = 0; i < analyzed.length; i++) {
    const a = analyzed[i];
    paceCounts[a.pace.label] = (paceCounts[a.pace.label] || 0) + 1;
    if (a.bgText) bgLines.push(`\`[${padIdx(i)}]\``);
    if (a.holdMax >= HOLD_THRESHOLD_SEC) holdLines.push(`\`[${padIdx(i)}]\``);
    if (i > 0 && Number.isFinite(a.startSec) && Number.isFinite(analyzed[i - 1].endSec)) {
      const g = a.startSec - analyzed[i - 1].endSec;
      a.gap = g;
      if (g >= 0) gaps.push(g);
      if (g >= GAP_BREAK_SEC) longGapLines.push(`\`[${padIdx(i)}]\``);
    } else {
      a.gap = NaN;
    }
  }

  const avg = (arr) => (arr.length ? (arr.reduce((s, v) => s + v, 0) / arr.length).toFixed(2) + 's' : '-');
  const today = new Date().toISOString().slice(0, 10);
  const durLabel = meta.durationSec > 0 ? fmtTime(meta.durationSec) : '-';
  const selectedList = Array.from(selectedSet).sort((a, b) => a - b).map((i) => `[${padIdx(i)}]`);

  const out = [];
  out.push(`# Skrip Gerak Lirik — ${meta.title}`);
  out.push(`> **Artis:** ${meta.artist} · **Durasi:** ${durLabel} · **Total Baris:** ${list.length} · **Timing:** ${timingMode}${track?.id ? ` · **ID:** \`${String(track.id)}\`` : ''}`);
  out.push(`> **Diekspor:** ${today} · **Format:** \`neyhra-cue-v1\`${selectedList.length ? ` · **Ditandai di editor (★):** ${selectedList.join(', ')}` : ''}`);
  out.push('');

  out.push('## Ringkasan Tempo & Struktur Otomatis');
  out.push('*Statistik ini nanti dipakai untuk mengondisikan pola gerak dan kurva kamu ke lagu lain.*');
  out.push(`- **Rata-rata durasi baris:** ${avg(durs)} · **Rata-rata jeda antar baris:** ${avg(gaps)}`);
  const paceSummary = durs.length ? `lambat ${paceCounts.lambat} · sedang ${paceCounts.sedang} · cepat ${paceCounts.cepat}` : 'belum tersedia (tanpa waktu)';
  out.push(`- **Distribusi tempo:** ${paceSummary}`);
  out.push(`- **Jeda panjang (>= ${GAP_BREAK_SEC.toFixed(1)}s):** ${longGapLines.length ? longGapLines.join(', ') : 'tidak ada'}`);
  out.push(`- **Ada vokal latar \`(...)\`:** ${bgLines.length ? bgLines.join(', ') : 'tidak ada'}`);
  out.push(`- **Ada kata ditahan (>= ${HOLD_THRESHOLD_SEC.toFixed(2)}s):** ${holdLines.length ? holdLines.join(', ') : 'tidak ada'}`);
  out.push('');

  out.push('## Aturan Global (Opsional — Isi Bebas)');
  out.push('- mood: ');
  out.push('- tema_utama: ');
  out.push('- rasio: ');
  out.push('- gaya_default: ');
  out.push('- catatan_umum: ');
  out.push('');

  out.push('## Panduan Kurva & Opsi (Bisa Copy-Paste)');
  out.push('Boleh isi **nama preset** ATAU **4 angka kurva `x1, y1, x2, y2`** (sama persis dengan grafik cubic-bezier di editor gerak). Field kosong = ikut default / baris sebelumnya.');
  out.push('');
  out.push('| Preset | Nilai Kurva | Rasa Gerak |');
  out.push('| :--- | :--- | :--- |');
  for (const c of CURVE_PRESETS) {
    out.push(`| \`${c.name}\` | \`${c.value}\` | ${c.feel} |`);
  }
  out.push('');
  out.push('- **Scene:** `mograph`, `ui_story`, `ui_chat`, `ui_thread_card`, `ui_thought_note`, `ui_ai_reply`, `ui_lyric_player`, `ui_paper_split`, `ui_outro_minimal`, `ui_player_card`, `ui_toast_stack`, `ui_search_prompt`, `kinetic_row`, `bento_type` *(atau tulis ide scene baru)*');
  out.push('- **Transisi masuk:** `card-drop`, `whip-left`, `drop-dark`, `app-switcher`, `push-up`, `slide-up`, `slide-left`, `slide-right`, `slide-down`, `zoom-push`, `zoom-pull`, `cross-card`, `cut`, `fade`');
  out.push('- **Efek teks:** `wipe`, `pop`, `rise`, `typewriter`, `blur-focus` · **Unit:** `kata`, `suku-kata`, `baris`');
  out.push('- **Bagian lagu:** `intro`, `verse`, `pre-chorus`, `chorus`, `post-chorus`, `bridge`, `drop`, `outro`');
  out.push('- **Titik tukar:** `0.50` *(tengah)* — `0.35` scene baru muncul lebih awal, `0.65` lebih akhir');
  out.push('');

  out.push('## Timeline Lirik (Edit Bagian Ini)');
  out.push('*Isi hanya baris yang mau kamu atur. Kamu juga boleh langsung menulis komentar bebas di `catatan:` (mis. "pas kata [3] zoom cepat 1.15x lalu melambat").*');
  out.push('');

  for (const a of analyzed) {
    if (Number.isFinite(a.gap) && a.gap >= GAP_BREAK_SEC) {
      out.push(`> **[JEDA ${a.gap.toFixed(2)}s — peluang ganti scene / instrumental / transisi besar]**`);
      out.push('');
    }
    const star = selectedSet.has(a.i) ? ' ★' : '';
    const gapLabel = Number.isFinite(a.gap)
      ? (a.gap < -0.05 ? `overlap ${Math.abs(a.gap).toFixed(2)}s` : `+${Math.max(0, a.gap).toFixed(2)}s`)
      : '-';
    const durStr = Number.isFinite(a.dur) ? `${a.dur.toFixed(2)}s` : '-';
    const paceStr = Number.isFinite(a.dur) && a.dur > 0 ? `${a.pace.label} (${a.pace.wps.toFixed(1)} kata/d)` : `${a.wordCount} kata`;
    const timeRange = anyTimed ? `${fmtTs(a.startSec)} -> ${fmtTs(a.endSec)}` : `baris ${a.i + 1}`;

    out.push(`### [${padIdx(a.i)}] ${timeRange} | dur ${durStr} | gap ${gapLabel} | ${paceStr}${star}`);
    out.push(`> **${a.text || '♪'}**`);
    if (a.bgText) {
      const bgFirst = a.bgWords[0];
      const bgLast = a.bgWords[a.bgWords.length - 1];
      const bgRange = Number.isFinite(bgFirst?.startSec) && Number.isFinite(bgLast?.endSec)
        ? ` \`[${fmtSec(bgFirst.startSec)} -> ${fmtSec(bgLast.endSec)}]\``
        : '';
      out.push(`> *${ensureParensText(a.bgText)}*${bgRange}`);
    }
    if (a.grouped.length) {
      out.push(`- timing: ${formatWordTimeline(a.grouped)}`);
    }
    out.push('- bagian: ');
    out.push('- scene: ');
    out.push('- transisi: ');
    out.push('- kurva_transisi: ');
    out.push('- durasi_transisi: ');
    out.push('- efek_teks: ');
    out.push('- kurva_teks: ');
    out.push('- kamera: ');
    out.push('- catatan: ');
    out.push('');
  }

  out.push('---');
  out.push('');
  out.push('## Data Mentah Presisi (Jangan Diedit — Untuk Pembacaan Akurat)');
  out.push('```json');
  const headerObj = {
    v: 1,
    format: 'neyhra-cue-v1',
    id: String(track?.id || ''),
    t: meta.title,
    a: meta.artist,
    d: meta.durationSec > 0 ? Math.round(meta.durationSec) : 0,
    synced: Boolean(synced || anyTimed),
    wordSynced: Boolean(wordSynced || anyWords),
    hasSyllables: anySyllables
  };
  out.push(`{"meta":${safeJsonLine(headerObj)},"lines":[`);
  analyzed.forEach((a, idx) => {
    const rec = {
      i: idx + 1,
      s: toMs(a.startSec),
      e: toMs(a.endSec),
      txt: a.text
    };
    if (a.bgText) rec.bg = a.bgText;
    const pw = packRawWords(a.rawWords);
    if (pw) rec.w = pw;
    const pbw = packRawWords(a.bgWords);
    if (pbw) rec.bw = pbw;
    const comma = idx + 1 < analyzed.length ? ',' : '';
    out.push(`${safeJsonLine(rec)}${comma}`);
  });
  out.push(']}');
  out.push('```');
  out.push('');

  return out.join('\n');
}
