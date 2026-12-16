/* Entry point for NeyhraMusic modular mograph engine (zero bundler, Native ES Modules) */
import { SCENES_META, hasScene, getSceneMeta, getDefaultOptions, loadScene } from './registry.js';
import { bindLegacyLyricHelpers } from './core/lyrics.js';

let initPromise = null;

function loadLegacyExtras() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.NM_EXTRAS) return Promise.resolve(window.NM_EXTRAS);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="/extras.js"]');
    if (existing) {
      if (window.NM_EXTRAS) return resolve(window.NM_EXTRAS);
      existing.addEventListener('load', () => (window.NM_EXTRAS ? resolve(window.NM_EXTRAS) : reject(new Error('NM_EXTRAS missing'))), { once: true });
      existing.addEventListener('error', () => reject(new Error('Gagal memuat modul ekstra')), { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = '/extras.js';
    s.async = true;
    s.onload = () => (window.NM_EXTRAS ? resolve(window.NM_EXTRAS) : reject(new Error('NM_EXTRAS missing')));
    s.onerror = () => reject(new Error('Gagal memuat modul ekstra'));
    document.head.appendChild(s);
  });
}

export function createMographBridge() {
  return {
    styles: SCENES_META,
    hasScene,
    getSceneMeta,
    getDefaultOptions,
    loadScene,
    async renderStatic(id, ctx, env) {
      const scene = await loadScene(id);
      const mergedOpts = { ...getDefaultOptions(id), ...(env?.options || {}) };
      return scene.renderStatic(ctx, { ...env, options: mergedOpts });
    },
    async createSession(id, env) {
      const scene = await loadScene(id);
      const mergedOpts = { ...getDefaultOptions(id), ...(env?.options || {}) };
      return scene.createSession({ ...env, options: mergedOpts });
    }
  };
}

export function attachMographToExtras(ext) {
  if (!ext || typeof ext.registerMographBridge !== 'function') return ext;
  const bridge = createMographBridge();
  const helpers = ext.registerMographBridge(bridge);
  if (helpers) bindLegacyLyricHelpers(helpers);
  if (typeof window !== 'undefined') {
    window.NM_MOGRAPH = { SCENES_META, hasScene, getSceneMeta, getDefaultOptions, loadScene, initMograph, exportCueSheet };
  }
  return ext;
}

export function initMograph() {
  if (initPromise) return initPromise;
  initPromise = loadLegacyExtras()
    .then((ext) => attachMographToExtras(ext))
    .catch((err) => {
      initPromise = null;
      throw err;
    });
  return initPromise;
}

let cueSheetPromise = null;
export async function exportCueSheet(opts) {
  if (!cueSheetPromise) {
    cueSheetPromise = import('./core/cue-sheet.js').catch((err) => {
      cueSheetPromise = null;
      throw err;
    });
  }
  const mod = await cueSheetPromise;
  return {
    filename: mod.getCueSheetFilename(opts?.track),
    content: mod.buildLyricCueSheet(opts)
  };
}

export { SCENES_META, hasScene, getSceneMeta, getDefaultOptions, loadScene };
