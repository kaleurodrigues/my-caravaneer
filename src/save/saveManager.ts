import type { Appearance } from '../game/characters/appearance';
import type { MemberStats } from '../game/characters/stats';
import type { CargoItems } from '../game/items/items';
import newGameData from '../data/newGame.json';
import type { FoodStock } from '../game/items/foods';
import type { GoodStock } from '../game/items/goods';
import type { TransportCount } from '../game/items/transports';
import type { MarketState } from '../game/world/market';
import type { DeathCause } from '../game/characters/health';
import type { Supplies } from '../game/world/supplies';
import { readJson, type KeyValueStorage } from './storage';
import type { HiredMember, HiringState } from '../game/world/hiring';
import type { WorldState } from '../game/world/session';

/** Lista com os ids de todos os saves (o localStorage não tem como listar chaves por prefixo de forma portátil). */
export const SAVE_INDEX_KEY = 'caravaneer3.saves';
/** Cada save fica na sua própria chave: prefixo + id. */
export const SAVE_SLOT_PREFIX = 'caravaneer3.save.';
/** Pontos de volta de cada save, para quem morre: prefixo + id. */
export const CHECKPOINT_PREFIX = 'caravaneer3.ponto.';
export const MAX_CHECKPOINTS = 3;
/** Chave da época em que só existia um save; é migrada para a lista na primeira leitura. */
export const LEGACY_SAVE_KEY = 'caravaneer3.save';
export const SAVE_VERSION = 1;

export interface GameState {
  money: number;
  day: number;
  location: string;
  /** Personagem do jogador, criado ao começar o jogo (saves antigos não têm). */
  player?: PlayerData;
  /** Pessoas contratadas, na ordem em que entraram. */
  hired?: HiredMember[];
  /** Quem procura trabalho em cada localidade já visitada, pelo id dela. */
  hiring?: Record<string, HiringState>;
  /** Posição, relógio e névoa do mapa-múndi (criado ao entrar no mapa pela primeira vez). */
  world?: WorldState;
  /** Comida e água da caravana (saves antigos não têm: começam com o inicial). */
  supplies?: Supplies;
  /** Alimentos da carga, em kg de cada um. Saves antigos só têm `supplies.food`, em kg. */
  foods?: FoodStock;
  /** Mercadorias de comércio na carga. */
  goods?: GoodStock;
  /** Compras que ainda estão com a caravana, por produto: unidades e quanto custaram ao todo. */
  bought?: Record<string, { units: number; total: number }>;
  /** Mercados em que o jogador negociou, pelo id da localidade. */
  markets?: Record<string, MarketState>;
  /** Itens equipáveis soltos na carga (saves antigos não têm: começam com o inicial). */
  items?: CargoItems;
  /** Transportes da caravana, por tipo. */
  transports?: TransportCount;
  /** Saves antigos: só havia camelos. */
  camels?: number;
  /** Do que o jogador morreu, quando o jogo acabou. */
  death?: DeathCause;
}

export interface PlayerData extends MemberStats {
  name: string;
  appearance: Appearance;
}

export interface SaveFile {
  id: string;
  version: number;
  savedAt: string;
  state: GameState;
}

export function createNewGameState(player?: PlayerData): GameState {
  const state: GameState = { ...newGameData };
  if (player) state.player = player;
  return state;
}

function isValidSave(save: Partial<SaveFile> | null): boolean {
  return !!save && save.version === SAVE_VERSION && typeof save.state === 'object' && save.state !== null;
}

function newId(now: Date): string {
  return `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Vários saves, cada um numa chave do storage, com um índice para listá-los. */
export class SaveManager {
  constructor(private readonly storage: KeyValueStorage) {
    this.migrateLegacySave();
  }

  /** Todos os saves válidos, do mais recente para o mais antigo. */
  list(): SaveFile[] {
    return this.ids()
      .map((id) => this.load(id))
      .filter((save): save is SaveFile => save !== null)
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }

  hasSaves(): boolean {
    return this.list().length > 0;
  }

  load(id: string): SaveFile | null {
    const save = readJson<SaveFile>(this.storage, SAVE_SLOT_PREFIX + id);
    if (!isValidSave(save)) return null;
    return { ...save!, id };
  }

  /** Cria um save novo, sem mexer nos outros. */
  create(state: GameState, now: Date = new Date()): SaveFile {
    return this.save(newId(now), state, now);
  }

  /** Grava (ou sobrescreve) o save com esse id. */
  save(id: string, state: GameState, now: Date = new Date()): SaveFile {
    const file: SaveFile = { id, version: SAVE_VERSION, savedAt: now.toISOString(), state };
    this.storage.setItem(SAVE_SLOT_PREFIX + id, JSON.stringify(file));
    const ids = this.ids();
    if (!ids.includes(id)) this.writeIds([...ids, id]);
    return file;
  }

  delete(id: string): void {
    this.storage.removeItem(SAVE_SLOT_PREFIX + id);
    this.storage.removeItem(CHECKPOINT_PREFIX + id);
    this.writeIds(this.ids().filter((other) => other !== id));
  }

  /** Estados guardados ao chegar às localidades, do mais recente para o mais antigo. */
  checkpoints(id: string): GameState[] {
    const list = readJson<unknown>(this.storage, CHECKPOINT_PREFIX + id);
    return Array.isArray(list) ? (list as GameState[]) : [];
  }

  /** Guarda um ponto de volta. No mesmo lugar e no mesmo dia, troca o anterior. */
  addCheckpoint(id: string, state: GameState): void {
    const same = (c: GameState) => c.day === state.day && c.location === state.location;
    const list = [state, ...this.checkpoints(id).filter((c) => !same(c))].slice(0, MAX_CHECKPOINTS);
    try {
      this.storage.setItem(CHECKPOINT_PREFIX + id, JSON.stringify(list));
    } catch {
      // Sem espaço no navegador: o jogo segue, só sem este ponto de volta.
    }
  }

  /** Volta o save para um ponto; os mais recentes que ele deixam de valer. */
  restore(id: string, index: number): void {
    const list = this.checkpoints(id).slice(index);
    if (!list.length) return;
    this.save(id, list[0]);
    this.storage.setItem(CHECKPOINT_PREFIX + id, JSON.stringify(list));
  }

  private ids(): string[] {
    const ids = readJson<unknown>(this.storage, SAVE_INDEX_KEY);
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  }

  private writeIds(ids: string[]): void {
    this.storage.setItem(SAVE_INDEX_KEY, JSON.stringify(ids));
  }

  private migrateLegacySave(): void {
    const legacy = readJson<SaveFile>(this.storage, LEGACY_SAVE_KEY);
    if (legacy === null && this.storage.getItem(LEGACY_SAVE_KEY) === null) return;
    if (isValidSave(legacy)) {
      const savedAt = new Date(legacy!.savedAt);
      this.save(newId(savedAt), legacy!.state, isNaN(savedAt.getTime()) ? new Date() : savedAt);
    }
    this.storage.removeItem(LEGACY_SAVE_KEY);
  }
}
