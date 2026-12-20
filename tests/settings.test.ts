import { DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, saveSettings } from '../src/save/settings';
import { memoryStorage } from './memoryStorage';

describe('settings', () => {
  it('usa os padrões sem nada salvo', () => {
    expect(loadSettings(memoryStorage())).toEqual(DEFAULT_SETTINGS);
  });

  it('salva e recarrega', () => {
    const storage = memoryStorage();
    saveSettings(storage, { musicVolume: 10, sfxVolume: 20, fullscreen: true });
    expect(loadSettings(storage)).toEqual({ musicVolume: 10, sfxVolume: 20, fullscreen: true });
  });

  it('corrige valores inválidos', () => {
    const storage = memoryStorage();
    storage.setItem(SETTINGS_KEY, JSON.stringify({ musicVolume: 500, sfxVolume: 'alto', fullscreen: 1 }));
    expect(loadSettings(storage)).toEqual({ ...DEFAULT_SETTINGS, musicVolume: 100 });
  });
});
