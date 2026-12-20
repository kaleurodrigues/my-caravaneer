import { SAVE_KEY, SaveManager, createNewGameState } from '../src/save/saveManager';
import { memoryStorage } from './memoryStorage';

describe('SaveManager', () => {
  it('começa sem save', () => {
    expect(new SaveManager(memoryStorage()).hasSave()).toBe(false);
  });

  it('salva e carrega o estado', () => {
    const saves = new SaveManager(memoryStorage());
    const state = createNewGameState();
    saves.save(state, new Date('2026-01-01T00:00:00Z'));
    expect(saves.hasSave()).toBe(true);
    expect(saves.load()).toEqual({ version: 1, savedAt: '2026-01-01T00:00:00.000Z', state });
  });

  it('ignora save corrompido ou de outra versão', () => {
    const storage = memoryStorage();
    const saves = new SaveManager(storage);
    storage.setItem(SAVE_KEY, '{quebrado');
    expect(saves.hasSave()).toBe(false);
    storage.setItem(SAVE_KEY, JSON.stringify({ version: 999, state: {} }));
    expect(saves.hasSave()).toBe(false);
  });

  it('apaga o save', () => {
    const saves = new SaveManager(memoryStorage());
    saves.save(createNewGameState());
    saves.delete();
    expect(saves.hasSave()).toBe(false);
  });

  it('cria um estado novo independente a cada vez', () => {
    const a = createNewGameState();
    a.money = 0;
    expect(createNewGameState().money).toBeGreaterThan(0);
  });
});
