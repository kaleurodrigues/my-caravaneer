import type { Appearance } from '../game/characters/appearance';
import type { Attributes } from '../game/characters/attributes';
import newGameData from '../data/newGame.json';
import { readJson, type KeyValueStorage } from './storage';

export const SAVE_KEY = 'caravaneer3.save';
export const SAVE_VERSION = 1;

export interface GameState {
  money: number;
  day: number;
  location: string;
  /** Personagem do jogador, criado ao começar o jogo (saves antigos não têm). */
  player?: PlayerData;
}

export interface PlayerData {
  name: string;
  appearance: Appearance;
  attributes: Attributes;
}

export interface SaveFile {
  version: number;
  savedAt: string;
  state: GameState;
}

export function createNewGameState(player?: PlayerData): GameState {
  return player ? { ...newGameData, player } : { ...newGameData };
}

export class SaveManager {
  constructor(private readonly storage: KeyValueStorage) {}

  hasSave(): boolean {
    return this.load() !== null;
  }

  load(): SaveFile | null {
    const save = readJson<SaveFile>(this.storage, SAVE_KEY);
    if (!save || save.version !== SAVE_VERSION || typeof save.state !== 'object') {
      return null;
    }
    return save;
  }

  save(state: GameState, now: Date = new Date()): SaveFile {
    const file: SaveFile = { version: SAVE_VERSION, savedAt: now.toISOString(), state };
    this.storage.setItem(SAVE_KEY, JSON.stringify(file));
    return file;
  }

  delete(): void {
    this.storage.removeItem(SAVE_KEY);
  }
}
