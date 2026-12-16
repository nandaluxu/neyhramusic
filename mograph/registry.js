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

const OPT_CURSOR = {
  key: 'showCursor',
  label: 'Kursor',
  desc: 'Tampilkan gerakan panah kursor yang mengklik tombol',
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
  }
];

const META_MAP = new Map(SCENES_META.map((m) => [m.id, m]));

const LOADERS = {
  ui_mix: () => import('./scenes/ui-mix.js'),
  ui_player_card: () => import('./scenes/ui-player-card.js'),
  ui_toast_stack: () => import('./scenes/ui-toast-stack.js'),
  ui_search_prompt: () => import('./scenes/ui-search-prompt.js')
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
