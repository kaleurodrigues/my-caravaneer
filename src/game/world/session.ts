import type { GameState } from '../../save/saveManager';
import { Fog } from './fog';
import { findPath, stepHours, type Path } from './pathfinding';
import {
  REGIONS,
  START_ID,
  WORLD_VERSION,
  getWorldMap,
  idx,
  inBounds,
  settlementAt,
  settlementById,
  type Settlement,
  type SettlementType,
  type WorldMap,
} from './worldMap';

/** Parte do save que pertence ao mapa-múndi. */
export interface WorldState {
  /** Versão do mapa; se o mapa mudar, a parte do mundo do save recomeça. */
  version: number;
  /** Posição da caravana em casas (o centro da casa é o número inteiro). */
  x: number;
  y: number;
  /** Hora do dia, de 0 a 24. */
  hour: number;
  /** Névoa já descoberta (ver Fog.encode). */
  explored: string;
  unlockedRegions: number[];
  visitedCities: string[];
  /** Tipo atual das localidades que mudaram (um vilarejo que cresceu, por exemplo). */
  settlementTypes: Record<string, SettlementType>;
  /** Velocidade do tempo escolhida pelo jogador (1x a 4x). Saves antigos não têm: vale 1. */
  speed?: number;
}

/** Raio de visão da caravana, em casas. */
export const VISION_RADIUS = 8;
/** Horas de jogo por segundo real enquanto a caravana anda. */
export const TRAVEL_HOURS_PER_SECOND = 3;
/** Horas de jogo por segundo real enquanto espera ou acampa. */
export const WAIT_HOURS_PER_SECOND = 6;
export const START_HOUR = 8;
/** Velocidades do tempo que o jogador pode escolher. */
export const SPEEDS = [1, 2, 3, 4] as const;

export function createWorldState(): WorldState {
  const start = settlementById(START_ID)!;
  const fog = new Fog(getWorldMap().width, getWorldMap().height);
  fog.reveal(start.x, start.y, VISION_RADIUS + 4);
  return {
    version: WORLD_VERSION,
    x: start.x,
    y: start.y,
    hour: START_HOUR,
    explored: fog.encode(),
    unlockedRegions: [0],
    visitedCities: [START_ID],
    settlementTypes: {},
  };
}

export type Activity =
  | { kind: 'idle' }
  | { kind: 'travel'; path: Path; seg: number; progress: number }
  | { kind: 'wait'; label: string; remaining: number };

export type TravelResult =
  | { ok: true; hours: number }
  | { ok: false; reason: 'bloqueada' | 'intransitavel' | 'sem-caminho' | 'aqui' };

type Listener = () => void;
type MessageListener = (text: string) => void;

/** Estado vivo do mapa-múndi: viagem, relógio e névoa. Não depende do Phaser. */
export class WorldSession {
  readonly map: WorldMap;
  readonly fog: Fog;
  readonly world: WorldState;
  activity: Activity = { kind: 'idle' };
  /** Aumenta sempre que a névoa ou as regiões mudam, para a cena redesenhar. */
  fogVersion = 0;
  private listeners = new Set<Listener>();
  private messageListeners = new Set<MessageListener>();

  constructor(
    readonly state: GameState,
    private readonly persist: (state: GameState) => void,
  ) {
    this.map = getWorldMap();
    if (!state.world || state.world.version !== WORLD_VERSION) state.world = createWorldState();
    state.world.settlementTypes ??= {};
    this.world = state.world;
    this.fog = Fog.decode(this.map.width, this.map.height, this.world.explored);
    this.fog.reveal(this.tileX, this.tileY, VISION_RADIUS);
  }

  get tileX(): number {
    return Math.round(this.world.x);
  }
  get tileY(): number {
    return Math.round(this.world.y);
  }

  get regionHere(): number {
    return this.map.region[idx(this.tileX, this.tileY)];
  }

  /** Localidade em que a caravana está parada (ou passando por dentro). */
  get cityHere(): Settlement | undefined {
    return settlementAt(this.tileX, this.tileY);
  }

  /** Tipo atual de uma localidade (o do save, se mudou; senão o inicial). */
  settlementType(s: Settlement): SettlementType {
    return this.world.settlementTypes[s.id] ?? s.type;
  }

  /** Muda o tipo de uma localidade (crescimento, destruição...). O mapa não precisa ser refeito. */
  setSettlementType(id: string, type: SettlementType): void {
    const s = settlementById(id);
    if (!s) return;
    if (type === s.type) delete this.world.settlementTypes[id];
    else this.world.settlementTypes[id] = type;
    this.settlementsVersion++;
    this.save();
    this.notify();
  }

  /** Aumenta quando o tipo de alguma localidade muda, para a cena trocar os ícones. */
  settlementsVersion = 0;

  isUnlocked(region: number): boolean {
    return this.world.unlockedRegions.includes(region);
  }

  /** Horas que faltam para chegar ao destino atual. */
  get remainingHours(): number {
    const a = this.activity;
    if (a.kind === 'wait') return a.remaining;
    if (a.kind !== 'travel') return 0;
    let total = 0;
    const t = a.path.tiles;
    for (let s = a.seg; s < t.length - 1; s++) {
      const h = stepHours(t[s][0], t[s][1], t[s + 1][0], t[s + 1][1]);
      total += s === a.seg ? h * (1 - a.progress) : h;
    }
    return total;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onMessage(listener: MessageListener): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  /** Planeja e começa a viagem até a casa (x, y). */
  travelTo(x: number, y: number): TravelResult {
    if (!inBounds(x, y)) return { ok: false, reason: 'intransitavel' };
    if (!this.isUnlocked(this.map.region[idx(x, y)])) return { ok: false, reason: 'bloqueada' };
    if (x === this.tileX && y === this.tileY) return { ok: false, reason: 'aqui' };
    const path = findPath(this.map, [this.tileX, this.tileY], [x, y], (r) => this.isUnlocked(r));
    if (!path) return { ok: false, reason: 'sem-caminho' };
    // Começa do centro da casa atual.
    this.world.x = this.tileX;
    this.world.y = this.tileY;
    this.activity = { kind: 'travel', path, seg: 0, progress: 0 };
    this.state.location = 'viagem';
    this.notify();
    return { ok: true, hours: path.hours };
  }

  /** Espera ou acampa: o relógio anda sem a caravana sair do lugar. */
  wait(hours: number, label: string): void {
    this.activity = { kind: 'wait', label, remaining: hours };
    this.notify();
  }

  /** Interrompe a viagem ou a espera onde estiver. */
  stop(): void {
    if (this.activity.kind === 'idle') return;
    const wasTravel = this.activity.kind === 'travel';
    this.activity = { kind: 'idle' };
    if (wasTravel) this.settle();
    this.save();
    this.notify();
  }

  // --- Atalhos de desenvolvimento (o painel só existe no modo dev) ---

  /** Quando ligado, clicar no mapa teletransporta em vez de viajar. */
  devTeleport = false;

  /** Põe a caravana na casa (x, y) na hora, sem passar tempo. Ignora regiões fechadas. */
  teleport(x: number, y: number): boolean {
    if (!inBounds(x, y)) return false;
    this.activity = { kind: 'idle' };
    this.world.x = x;
    this.world.y = y;
    this.fogVersion++;
    this.enterTile(x, y);
    this.settle();
    this.save();
    this.notify();
    return true;
  }

  /** Revela o mapa todo e abre todas as regiões. */
  revealAll(): void {
    this.fog.bits.fill(255);
    for (const r of REGIONS) if (!this.isUnlocked(r.id)) this.world.unlockedRegions.push(r.id);
    this.fog.markAllDirty();
    this.fogVersion++;
    this.save();
    this.notify();
  }

  /** Velocidade do tempo (1x a 4x): acelera o relógio e o movimento da caravana juntos. */
  get speed(): number {
    return this.world.speed ?? 1;
  }

  /** Escolher uma velocidade também tira da pausa. */
  setSpeed(speed: number): void {
    const next = SPEEDS.includes(speed as (typeof SPEEDS)[number]) ? speed : 1;
    if (next === this.speed && !this.paused) return;
    this.world.speed = next;
    this.paused = false;
    this.notify();
  }

  /**
   * Pausa congela relógio e caravana. Fica só na partida aberta: ao carregar o jogo,
   * ele volta sem pausa, na última velocidade escolhida.
   */
  paused = false;

  setPaused(paused: boolean): void {
    if (paused === this.paused) return;
    this.paused = paused;
    this.notify();
  }

  /** Avança o jogo; só há passagem de tempo durante viagem ou espera. */
  tick(realSeconds: number): void {
    if (this.paused) return;
    realSeconds *= this.speed;
    const a = this.activity;
    if (a.kind === 'idle') return;
    if (a.kind === 'wait') {
      const h = Math.min(a.remaining, realSeconds * WAIT_HOURS_PER_SECOND);
      a.remaining -= h;
      this.advanceClock(h);
      if (a.remaining <= 1e-9) {
        this.activity = { kind: 'idle' };
        this.save();
      }
      this.notify();
      return;
    }

    let budget = realSeconds * TRAVEL_HOURS_PER_SECOND;
    const tiles = a.path.tiles;
    while (budget > 0 && a.seg < tiles.length - 1) {
      const [ax, ay] = tiles[a.seg];
      const [bx, by] = tiles[a.seg + 1];
      const segHours = stepHours(ax, ay, bx, by);
      const need = (1 - a.progress) * segHours;
      if (budget >= need) {
        budget -= need;
        this.advanceClock(need);
        a.seg++;
        a.progress = 0;
        this.world.x = bx;
        this.world.y = by;
        this.enterTile(bx, by);
      } else {
        a.progress += budget / segHours;
        this.advanceClock(budget);
        budget = 0;
        this.world.x = ax + (bx - ax) * a.progress;
        this.world.y = ay + (by - ay) * a.progress;
      }
    }
    if (a.seg >= tiles.length - 1 && this.activity === a) {
      this.activity = { kind: 'idle' };
      this.settle();
      this.save();
    }
    this.notify();
  }

  save(): void {
    this.world.explored = this.fog.encode();
    this.persist(this.state);
  }

  private settle(): void {
    this.state.location = this.cityHere?.id ?? 'deserto';
  }

  private advanceClock(hours: number): void {
    this.world.hour += hours;
    while (this.world.hour >= 24) {
      this.world.hour -= 24;
      this.state.day++;
      this.save();
    }
  }

  private enterTile(x: number, y: number): void {
    if (this.fog.reveal(x, y, VISION_RADIUS) > 0) this.fogVersion++;
    const place = settlementAt(x, y);
    if (!place) return;
    if (!this.world.visitedCities.includes(place.id)) {
      this.world.visitedCities.push(place.id);
      this.say(`Você chegou a ${place.name} pela primeira vez.`);
    }
    if (place.unlocks !== null && !this.isUnlocked(place.unlocks)) {
      this.world.unlockedRegions.push(place.unlocks);
      this.fog.markAllDirty();
      this.fogVersion++;
      this.say(`Nova região liberada: ${REGIONS[place.unlocks].name}.`);
    }
  }

  /** Mostra um aviso na tela (o HUD escuta). */
  say(text: string): void {
    this.messageListeners.forEach((l) => l(text));
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }
}

/** Uma localidade ocupa a sua casa e as vizinhas. */
export const cityAt = settlementAt;

/** "1 d 4 h", "5 h", "40 min". */
export function formatDuration(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  const total = Math.round(hours);
  const d = Math.floor(total / 24);
  const h = total % 24;
  if (!d) return `${h} h`;
  return h ? `${d} d ${h} h` : `${d} d`;
}

export function formatClock(hour: number): string {
  const totalMin = Math.floor(hour * 60);
  const h = Math.floor(totalMin / 60) % 24;
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Sessão em jogo, compartilhada entre o React (HUD) e o Phaser (cena do mapa). */
let active: WorldSession | null = null;
export const setActiveSession = (s: WorldSession | null) => {
  active = s;
};
export const getActiveSession = () => active;
