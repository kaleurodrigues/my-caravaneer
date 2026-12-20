import { readJson, type KeyValueStorage } from './storage';

export const SETTINGS_KEY = 'caravaneer3.settings';

export interface Settings {
  /** Volume da música, de 0 a 100. */
  musicVolume: number;
  /** Volume dos efeitos, de 0 a 100. */
  sfxVolume: number;
  fullscreen: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  musicVolume: 70,
  sfxVolume: 80,
  fullscreen: false,
};

const clampVolume = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : fallback;

export function loadSettings(storage: KeyValueStorage): Settings {
  const stored = readJson<Partial<Settings>>(storage, SETTINGS_KEY) ?? {};
  return {
    musicVolume: clampVolume(stored.musicVolume, DEFAULT_SETTINGS.musicVolume),
    sfxVolume: clampVolume(stored.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    fullscreen: typeof stored.fullscreen === 'boolean' ? stored.fullscreen : DEFAULT_SETTINGS.fullscreen,
  };
}

export function saveSettings(storage: KeyValueStorage, settings: Settings): void {
  storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
