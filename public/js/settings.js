// Remembers your choices in this browser.

export const DEFAULTS = {
  sideBySide: false,
  plainLabel: false,
  showSong: true,
  keepAwake: false,
  // how much rain, snow or fire; each is remembered separately
  rain: 60,
  snow: 60,
  fire: 60,
  lamp: 75,
};

const KEY = 'vinylroom.settings';

export function readJson(storage, key) {
  try { return JSON.parse(storage.getItem(key)); } catch { return null; }
}

export function writeJson(storage, key, value) {
  try { storage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked: carry on */ }
}

export function createSettings(storage, onChange) {
  const values = { ...DEFAULTS };
  const saved = readJson(storage, KEY);
  for (const key of Object.keys(DEFAULTS)) {
    const value = saved?.[key];
    if (typeof value !== typeof DEFAULTS[key]) continue;
    values[key] = typeof value === 'number' ? Math.min(100, Math.max(0, value)) : value;
  }
  return {
    values,
    set(key, value) {
      values[key] = value;
      writeJson(storage, KEY, values);
      onChange(values);
    },
  };
}
