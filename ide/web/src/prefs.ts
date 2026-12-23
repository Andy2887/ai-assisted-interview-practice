/** Editor preferences, remembered in this browser. */
export interface Prefs { fontSize: number; wordWrap: boolean; minimap: boolean }

const DEFAULTS: Prefs = { fontSize: 13, wordWrap: false, minimap: false };

export function loadPrefs(): Prefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('editor') ?? '{}') };
  } catch {
    return DEFAULTS;
  }
}

export const savePrefs = (prefs: Prefs) => localStorage.setItem('editor', JSON.stringify(prefs));
