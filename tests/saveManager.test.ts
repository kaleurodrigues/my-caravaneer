import {
  LEGACY_SAVE_KEY,
  SAVE_INDEX_KEY,
  SAVE_SLOT_PREFIX,
  SaveManager,
  createNewGameState,
} from '../src/save/saveManager';
import { memoryStorage } from './memoryStorage';

describe('SaveManager', () => {
  it('começa sem saves', () => {
    const saves = new SaveManager(memoryStorage());
    expect(saves.hasSaves()).toBe(false);
    expect(saves.list()).toEqual([]);
  });

  it('cria e carrega um save', () => {
    const saves = new SaveManager(memoryStorage());
    const state = createNewGameState();
    const file = saves.create(state, new Date('2026-01-01T00:00:00Z'));
    expect(saves.hasSaves()).toBe(true);
    expect(saves.load(file.id)).toEqual({ id: file.id, version: 1, savedAt: '2026-01-01T00:00:00.000Z', state });
  });

  it('guarda vários saves e lista do mais recente para o mais antigo', () => {
    const saves = new SaveManager(memoryStorage());
    const old = saves.create({ ...createNewGameState(), day: 3 }, new Date('2026-01-01T00:00:00Z'));
    const recent = saves.create({ ...createNewGameState(), day: 9 }, new Date('2026-02-01T00:00:00Z'));
    expect(old.id).not.toBe(recent.id);
    expect(saves.list().map((s) => s.state.day)).toEqual([9, 3]);
  });

  it('sobrescreve só o save indicado', () => {
    const saves = new SaveManager(memoryStorage());
    const a = saves.create(createNewGameState());
    const b = saves.create(createNewGameState());
    saves.save(a.id, { ...createNewGameState(), day: 7 });
    expect(saves.load(a.id)?.state.day).toBe(7);
    expect(saves.load(b.id)?.state.day).toBe(1);
    expect(saves.list()).toHaveLength(2);
  });

  it('apaga um save e mantém os outros', () => {
    const saves = new SaveManager(memoryStorage());
    const a = saves.create(createNewGameState());
    const b = saves.create(createNewGameState());
    saves.delete(a.id);
    expect(saves.load(a.id)).toBeNull();
    expect(saves.list().map((s) => s.id)).toEqual([b.id]);
  });

  it('ignora save corrompido ou de outra versão', () => {
    const storage = memoryStorage();
    storage.setItem(SAVE_INDEX_KEY, JSON.stringify(['quebrado', 'antigo']));
    storage.setItem(SAVE_SLOT_PREFIX + 'quebrado', '{quebrado');
    storage.setItem(SAVE_SLOT_PREFIX + 'antigo', JSON.stringify({ version: 999, state: {} }));
    expect(new SaveManager(storage).hasSaves()).toBe(false);
  });

  it('aguenta um índice corrompido', () => {
    const storage = memoryStorage();
    storage.setItem(SAVE_INDEX_KEY, '{quebrado');
    const saves = new SaveManager(storage);
    expect(saves.list()).toEqual([]);
    saves.create(createNewGameState());
    expect(saves.list()).toHaveLength(1);
  });

  it('migra o save único da versão anterior para a lista', () => {
    const storage = memoryStorage();
    const state = { ...createNewGameState(), day: 42 };
    storage.setItem(LEGACY_SAVE_KEY, JSON.stringify({ version: 1, savedAt: '2026-01-01T00:00:00.000Z', state }));
    const saves = new SaveManager(storage);
    expect(storage.getItem(LEGACY_SAVE_KEY)).toBeNull();
    expect(saves.list()).toHaveLength(1);
    expect(saves.list()[0]).toMatchObject({ savedAt: '2026-01-01T00:00:00.000Z', state });
    expect(new SaveManager(storage).list()).toHaveLength(1); // não migra de novo
  });

  it('cria um estado novo independente a cada vez', () => {
    const a = createNewGameState();
    a.money = 0;
    expect(createNewGameState().money).toBeGreaterThan(0);
  });
});
