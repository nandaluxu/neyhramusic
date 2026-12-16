/* Static scene metadata & lazy ES module loader registry (add new scenes in one place) */

const OPT_UNIT = {
  key: 'unit',
  label: 'Muncul Teks',
  desc: 'Tampil utuh per kata atau muncul per suku kata',
  type: 'segmented',
  default: 'word',
  choices: [
    { value: 'word', label: 'Kata' },
    { value: 'syllable', label: 'Suku Kata' }
  ]
};

const OPT_TRANS_SPEED = {
  key: 'transSpeed',
  label: 'Tempo Transisi',
  desc: 'Durasi perpindahan halus saat baris berganti',
  type: 'segmented',
  stack: true,
  default: 'normal',
  choices: [
    { value: 'fast', label: 'Cepat' },
    { value: 'normal', label: 'Pas' },
    { value: 'slow', label: 'Pelan' }
  ]
};

const OPT_BENTO_EASING = {
  key: 'easing',
  label: 'Gaya Gerak',
  desc: 'Pola percepatan perpindahan, sama seperti di Bento Type',
  type: 'segmented',
  stack: true,
  default: 'relay',
  choices: [
    { value: 'relay', label: 'Estafet' },
    { value: 'ease-out', label: 'Ease Out' },
    { value: 'ease-in-out', label: 'In-Out' },
    { value: 'spring', label: 'Spring' }
  ]
};

const OPT_WORD_ZOOM = {
  key: 'wordZoom',
  label: 'Zoom Per Kata',
  desc: 'Kamera mendekat dan mengikuti kata yang sedang dinyanyikan',
  type: 'segmented',
  stack: true,
  default: 'medium',
  choices: [
    { value: 'off', label: 'Mati' },
    { value: 'soft', label: 'Halus' },
    { value: 'medium', label: 'Pas' },
    { value: 'strong', label: 'Dekat' }
  ]
};

const OPT_CURSOR = {
  key: 'showCursor',
  label: 'Kursor',
  desc: 'Tampilkan gerakan panah kursor yang berinteraksi',
  type: 'toggle',
  default: true
};

const OPT_BG_GRID = {
  key: 'bgGrid',
  label: 'Pola Latar',
  desc: 'Titik tipis rapi yang bergerak pelan di latar belakang',
  type: 'toggle',
  default: true
};

// Ubah verifiedOnly ke false pada masing-masing scene jika sudah siap dibuka untuk semua pengguna
export const SCENES_META = [
  {
    id: 'ui_mix',
    name: 'UI Mix',
    badge: 'Baru',
    wordSyncedOnly: false,
    isMograph: true,
    verifiedOnly: true,
    options: [
      {
        key: 'pattern',
        label: 'Pola Scene',
        desc: 'Urutan tampilan bergantian dalam satu video',
        type: 'segmented',
        stack: true,
        default: 'auto',
        choices: [
          { value: 'auto', label: 'Campur' },
          { value: 'story', label: 'Alur UI' },
          { value: 'duo', label: 'Player + Toast' }
        ]
      },
      {
        key: 'transition',
        label: 'Transisi',
        desc: 'Gaya perpindahan antar tampilan di video',
        type: 'segmented',
        stack: true,
        default: 'auto',
        choices: [
          { value: 'auto', label: 'Otomatis' },
          { value: 'slide-up', label: 'Geser' },
          { value: 'zoom-push', label: 'Zoom' },
          { value: 'cross-card', label: 'Kartu' }
        ]
      },
      OPT_TRANS_SPEED,
      OPT_UNIT,
      OPT_CURSOR,
      OPT_BG_GRID
    ]
  },
  {
    id: 'ui_story',
    name: 'UI Story',
    badge: 'Baru',
    wordSyncedOnly: false,
    isMograph: true,
    verifiedOnly: true,
    fixedTheme: true,
    supportsIsland: true,
    options: [
      OPT_WORD_ZOOM,
      OPT_BENTO_EASING,
      OPT_TRANS_SPEED,
      OPT_UNIT,
      {
        key: 'outro',
        label: 'Layar Penutup',
        desc: 'Tampilkan judul lagu singkat di latar gelap pada akhir video',
        type: 'toggle',
        default: true
      }
    ]
  },
  {
    id: 'mograph',
    name: 'Mograph',
    badge: 'Eksperimental',
    badgeIcon: 'experimental',
    wordSyncedOnly: false,
    isMograph: true,
    verifiedOnly: false,
    fixedTheme: true,
    supportsIsland: false,
    options: [
      {
        key: 'accent',
        label: 'Warna Aksen',
        desc: 'Pilih warna utama teks dan garis di atas latar studio',
        type: 'segmented',
        stack: true,
        default: 'sage',
        choices: [
          { value: 'sage', label: 'Hijau' },
          { value: 'cover', label: 'Sampul' },
          { value: 'blue', label: 'Biru' },
          { value: 'rose', label: 'Merah Muda' }
        ]
      },
      {
        key: 'motion',
        label: 'Variasi Gerak',
        desc: 'Pilih pola perpindahan dan komposisi teks sepanjang video',
        type: 'segmented',
        stack: true,
        default: 'auto',
        choices: [
          { value: 'auto', label: 'Campur' },
          { value: 'dynamic', label: 'Dinamis' },
          { value: 'calm', label: 'Tenang' },
          { value: 'classic', label: 'Klasik' }
        ]
      },
      {
        key: 'intro',
        label: 'Intro Sampul',
        desc: 'Buka video dengan teks kecil dan kartu sampul memantul sebelum lirik pertama',
        type: 'toggle',
        default: true
      },
      {
        key: 'bgType',
        label: 'Teks Latar Besar',
        desc: 'Tampilkan huruf besar buram dan garis tepi di kedalaman latar',
        type: 'toggle',
        default: true
      },
      {
        key: 'flash',
        label: 'Kilatan Transisi',
        desc: 'Tambahkan kilatan cahaya hangat keemasan dan sapuan akhir',
        type: 'toggle',
        default: true
      },
      {
        key: 'outro',
        label: 'Layar Penutup',
        desc: 'Akhiri video dengan teks judul kecil di tengah layar bersih',
        type: 'toggle',
        default: true
      }
    ]
  },
  {
    id: 'ui_player_card',
    name: 'UI Player',
    wordSyncedOnly: false,
    isMograph: true,
    verifiedOnly: true,
    options: [OPT_UNIT, OPT_TRANS_SPEED, OPT_BG_GRID]
  },
  {
    id: 'ui_toast_stack',
    name: 'UI Toast',
    wordSyncedOnly: false,
    isMograph: true,
    verifiedOnly: true,
    options: [OPT_UNIT, OPT_TRANS_SPEED, OPT_CURSOR, OPT_BG_GRID]
  },
  {
    id: 'ui_search_prompt',
    name: 'UI Prompt',
    wordSyncedOnly: false,
    isMograph: true,
    verifiedOnly: true,
    options: [OPT_UNIT, OPT_TRANS_SPEED, OPT_CURSOR, OPT_BG_GRID]
  },
  {
    id: 'ui_chat',
    name: 'UI Chat',
    badge: 'Baru',
    wordSyncedOnly: false,
    isMograph: true,
    verifiedOnly: true,
    fixedTheme: true,
    supportsIsland: true,
    options: [
      {
        key: 'mode',
        label: 'Suasana Chat',
        desc: 'Mulai terang lalu meredup saat baris akhir, atau kunci satu gaya',
        type: 'segmented',
        stack: true,
        default: 'auto',
        choices: [
          { value: 'auto', label: 'Otomatis' },
          { value: 'light', label: 'Terang' },
          { value: 'focus', label: 'Sorot' }
        ]
      },
      {
        key: 'side',
        label: 'Posisi Balon',
        desc: 'Atur gelembung pesan muncul di kiri, kanan, atau bergantian',
        type: 'segmented',
        stack: true,
        default: 'alt',
        choices: [
          { value: 'alt', label: 'Gantian' },
          { value: 'left', label: 'Kiri' },
          { value: 'right', label: 'Kanan' }
        ]
      },
      {
        key: 'tilt',
        label: 'Gerak Kamera',
        desc: 'Miringkan dan geser sudut pandang tipis mengikuti pesan terbaru',
        type: 'toggle',
        default: true
      },
      OPT_WORD_ZOOM,
      OPT_UNIT
    ]
  },
  {
    id: 'ui_thread_card',
    name: 'UI Thread',
    badge: 'Baru',
    wordSyncedOnly: false,
    isMograph: true,
    verifiedOnly: true,
    fixedTheme: true,
    supportsIsland: true,
    options: [
      {
        key: 'cardStyle',
        label: 'Isi Kartu Besar',
        desc: 'Tampilkan kata kunci baris aktif atau pasangkan dua baris berurutan',
        type: 'segmented',
        default: 'hero',
        choices: [
          { value: 'hero', label: 'Kata Kunci' },
          { value: 'pair', label: 'Pasangan' }
        ]
      },
      OPT_WORD_ZOOM,
      OPT_UNIT
    ]
  },
  {
    id: 'ui_thought_note',
    name: 'UI Pikiran',
    badge: 'Baru',
    wordSyncedOnly: false,
    isMograph: true,
    verifiedOnly: true,
    fixedTheme: true,
    supportsIsland: true,
    options: [
      {
        key: 'accentPop',
        label: 'Aksen Kata Akhir',
        desc: 'Warna sorotan menyala pada kata penutup di dalam balon',
        type: 'segmented',
        stack: true,
        default: 'redgreen',
        choices: [
          { value: 'redgreen', label: 'Merah-Hijau' },
          { value: 'blue', label: 'Biru' },
          { value: 'white', label: 'Putih' }
        ]
      },
      OPT_WORD_ZOOM,
      OPT_UNIT
    ]
  },
  {
    id: 'ui_ai_reply',
    name: 'UI Balasan',
    badge: 'Baru',
    wordSyncedOnly: false,
    isMograph: true,
    verifiedOnly: true,
    fixedTheme: true,
    supportsIsland: true,
    options: [
      {
        key: 'mode',
        label: 'Alur Pesan',
        desc: 'Bergantian antara balon pertanyaan dan balasan, atau langsung balasan',
        type: 'segmented',
        default: 'dialog',
        choices: [
          { value: 'dialog', label: 'Dialog' },
          { value: 'reply', label: 'Balasan' }
        ]
      },
      OPT_WORD_ZOOM,
      OPT_CURSOR,
      OPT_UNIT
    ]
  },
  {
    id: 'ui_lyric_player',
    name: 'UI Lirik',
    badge: 'Baru',
    wordSyncedOnly: false,
    isMograph: true,
    verifiedOnly: true,
    fixedTheme: true,
    supportsIsland: true,
    options: [
      {
        key: 'glow',
        label: 'Cahaya Baris Aktif',
        desc: 'Tambahkan pendaran cahaya lembut pada baris yang sedang dinyanyikan',
        type: 'toggle',
        default: true
      },
      OPT_WORD_ZOOM,
      OPT_UNIT
    ]
  },
  {
    id: 'ui_paper_split',
    name: 'UI Kertas',
    badge: 'Baru',
    wordSyncedOnly: false,
    isMograph: true,
    verifiedOnly: true,
    fixedTheme: true,
    supportsIsland: true,
    options: [
      {
        key: 'highlight',
        label: 'Warna Stabilo',
        desc: 'Warna sorotan pena yang menyapu baris aktif di lembar lirik',
        type: 'segmented',
        stack: true,
        default: 'yellow',
        choices: [
          { value: 'yellow', label: 'Kuning' },
          { value: 'green', label: 'Hijau' },
          { value: 'blue', label: 'Biru' },
          { value: 'pink', label: 'Merah Muda' }
        ]
      },
      {
        key: 'zoom',
        label: 'Zoom Lembar',
        desc: 'Dekatkan kamera perlahan ke bagian teks lirik saat video berjalan',
        type: 'toggle',
        default: true
      },
      OPT_WORD_ZOOM,
      OPT_UNIT
    ]
  },
  {
    id: 'ui_outro_minimal',
    name: 'UI Outro',
    badge: 'Baru',
    wordSyncedOnly: false,
    isMograph: true,
    verifiedOnly: true,
    fixedTheme: true,
    supportsIsland: true,
    options: [
      {
        key: 'content',
        label: 'Isi Teks',
        desc: 'Tampilkan baris lirik yang dipilih atau judul beserta nama artis',
        type: 'segmented',
        default: 'lyric',
        choices: [
          { value: 'lyric', label: 'Lirik' },
          { value: 'title', label: 'Judul Lagu' }
        ]
      },
      OPT_WORD_ZOOM,
      OPT_UNIT
    ]
  }
];

const META_MAP = new Map(SCENES_META.map((m) => [m.id, m]));

const LOADERS = {
  ui_mix: () => import('./scenes/ui-mix.js'),
  ui_story: () => import('./scenes/ui-story.js'),
  mograph: () => import('./scenes/mograph.js'),
  ui_player_card: () => import('./scenes/ui-player-card.js'),
  ui_toast_stack: () => import('./scenes/ui-toast-stack.js'),
  ui_search_prompt: () => import('./scenes/ui-search-prompt.js'),
  ui_chat: () => import('./scenes/ui-chat.js'),
  ui_thread_card: () => import('./scenes/ui-thread-card.js'),
  ui_thought_note: () => import('./scenes/ui-thought-note.js'),
  ui_ai_reply: () => import('./scenes/ui-ai-reply.js'),
  ui_lyric_player: () => import('./scenes/ui-lyric-player.js'),
  ui_paper_split: () => import('./scenes/ui-paper-split.js'),
  ui_outro_minimal: () => import('./scenes/ui-outro-minimal.js')
};

const cache = new Map();

export function hasScene(id) {
  return META_MAP.has(id);
}

export function getSceneMeta(id) {
  return META_MAP.get(id) || null;
}

export function getDefaultOptions(id) {
  const meta = META_MAP.get(id);
  const out = {};
  if (!meta?.options) return out;
  for (const opt of meta.options) out[opt.key] = opt.default;
  return out;
}

export async function loadScene(id) {
  if (!LOADERS[id]) throw new Error(`Scene tidak ditemukan: ${id}`);
  if (!cache.has(id)) {
    const p = LOADERS[id]()
      .then((mod) => mod?.default || mod)
      .catch((err) => {
        cache.delete(id);
        throw err;
      });
    cache.set(id, p);
  }
  return cache.get(id);
}
