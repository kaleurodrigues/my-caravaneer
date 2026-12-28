import type { GameState, PlayerData } from '../../save/saveManager';
import { allowedAppearance, defaultAppearance } from '../characters/appearance';
import { startingAttributes } from '../characters/attributes';
import { pointsAvailable, withAllocation, xpGain, type Allocation } from '../characters/progress';
import { changeStatus, isDead, isThin, liveThrough, type DeathCause } from '../characters/health';
import { MORALE_DEATH, moralePerDay, type DayConditions } from '../characters/morale';
import { gatheredPerDay, visionFactor } from '../characters/caravanSkills';
import { START_EQUIPMENT, START_ITEMS, ITEMS, equipItem, fitsBody, inProgress, itemById, unequipSlot, wearable, type CargoItems, type EquipSlot } from '../items/items';
import { SUPPLY_UNIT, cargoLimit, cargoWeight, paceWith, supplyUnits, type StockKey } from '../items/cargo';
import { FOODS, FOOD_IDS, HUNTED, START_FOODS, averageTaste, eat, foodKcal, waterPerKcal, type FoodId, type FoodStock } from '../items/foods';
import { GOODS, type GoodId, type GoodStock } from '../items/goods';
import { productById, type Product } from '../items/products';
import { TRANSPORTS, caravanSpeed, countKind, transportCount, transportUse, type TransportCount } from '../items/transports';
import { MAX_MEMBERS, MAX_TRANSPORTS } from '../camp/limits';
import { Fog } from './fog';
import { WEEK, refreshApplicants, type Applicant, type HiredMember } from './hiring';
import { Market, recover } from './market';
import type { ShopId } from './shops';
import { findPath, smoothPosition, stepHours, type Path } from './pathfinding';
import { consumption, withDefaults, type Supplies } from './supplies';
import { seenSignals, type SeenSignal } from './signals';
import { MOON_CYCLE, skyAt, type Sky } from './sky';
import { BASE_KMH } from './terrain';
import {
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
  visitedCities: string[];
  /** Tipo atual das localidades que mudaram (um vilarejo que cresceu, por exemplo). */
  settlementTypes: Record<string, SettlementType>;
  /** Velocidade do tempo escolhida pelo jogador (1x a 4x). Saves antigos não têm: vale 1. */
  speed?: number;
  /** Onde o ciclo da lua estava no começo do jogo, em dias. Sorteado em cada jogo novo. */
  moonOffset?: number;
}

/** Área já conhecida em volta do ponto de partida de um jogo novo, em casas. */
export const START_KNOWN_RADIUS = 12;
/** Menor raio usado para revelar a névoa: a casa onde a caravana está sempre é vista. */
const MIN_REVEAL = 0.75;
/** Horas de jogo por segundo real enquanto a caravana anda. */
export const TRAVEL_HOURS_PER_SECOND = 1;
/** Horas de jogo por segundo real enquanto espera ou acampa. */
export const WAIT_HOURS_PER_SECOND = 2;
export const START_HOUR = 8;
/** Velocidades do tempo que o jogador pode escolher. */
export const SPEEDS = [1, 2, 3, 4] as const;

export function createWorldState(): WorldState {
  const start = settlementById(START_ID)!;
  const fog = new Fog(getWorldMap().width, getWorldMap().height);
  fog.reveal(start.x, start.y, START_KNOWN_RADIUS);
  return {
    version: WORLD_VERSION,
    x: start.x,
    y: start.y,
    hour: START_HOUR,
    explored: fog.encode(),
    visitedCities: [START_ID],
    settlementTypes: {},
    moonOffset: Math.random() * MOON_CYCLE,
  };
}

export type Activity =
  | { kind: 'idle' }
  | { kind: 'travel'; path: Path; seg: number; progress: number }
  | { kind: 'wait'; label: string; remaining: number };

const RAN_OUT: Partial<Record<keyof Supplies, string>> = {
  food: 'A comida acabou!',
  water: 'A água acabou!',
  hay: 'O feno dos animais acabou!',
  fuel: 'O combustível acabou! Os veículos não ajudam mais a carregar.',
};

/** Um trecho do plano de viagem: de uma parada (ou da caravana) até a seguinte. */
export interface PlanLeg {
  /** Parada de chegada (casa do mapa). */
  to: [number, number];
  /** Nome da localidade, se a parada for uma; senão null. */
  place: string | null;
  path: Path;
  km: number;
  hours: number;
}

/** Resumo do plano de viagem para o painel. */
export interface PlanSummary {
  legs: PlanLeg[];
  km: number;
  hours: number;
  /** Dia e hora de chegada, se partir agora. */
  arrivalDay: number;
  arrivalHour: number;
  /** Parte da velocidade normal com o peso de agora; em 0 a caravana não anda, e o tempo é o da velocidade normal. */
  pace: number;
  need: Supplies;
  have: Supplies;
}

export type PlanResult = { ok: true } | { ok: false; reason: 'intransitavel' | 'sem-caminho' | 'aqui' };

export type TravelResult =
  | { ok: true; hours: number }
  | { ok: false; reason: 'intransitavel' | 'sem-caminho' | 'aqui' | 'peso' };

export const TOO_HEAVY = 'Peso demais: a caravana não consegue andar.';

type Listener = () => void;
type MessageListener = (text: string) => void;

/** Estado vivo do mapa-múndi: viagem, relógio e névoa. Não depende do Phaser. */
/** Uma cesta de negócio: produto -> quantas unidades. */
export type Basket = Record<string, number>;

/**
 * Desfaz as mudanças de um conjunto de quantidades. O que é calculado (as calorias dos suprimentos) fica como está:
 * trocado por um número, ele parava de acompanhar os alimentos.
 */
function putBack(box: Record<string, number>, before: Record<string, number>): void {
  for (const key of Object.keys(box)) if (!(key in before)) delete box[key];
  for (const [key, value] of Object.entries(before)) if (!Object.getOwnPropertyDescriptor(box, key)?.get) box[key] = value;
}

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
    /** Guarda um ponto de volta quando a caravana para numa localidade. */
    private readonly checkpoint: (state: GameState) => void = () => {},
  ) {
    this.map = getWorldMap();
    if (!state.world || state.world.version !== WORLD_VERSION) state.world = createWorldState();
    state.world.settlementTypes ??= {};
    state.world.moonOffset ??= Math.random() * MOON_CYCLE;
    this.world = state.world;
    this.fog = Fog.decode(this.map.width, this.map.height, this.world.explored);
    // Cópia própria: o objeto inicial não pode ser compartilhado entre jogos.
    // Saves antigos tinham um alimento só, em kg.
    state.foods ??= state.supplies ? { 'carne-cabra': state.supplies.food } : { ...START_FOODS };
    state.supplies = withDefaults(state.supplies);
    // A comida dos suprimentos é sempre a soma das calorias dos alimentos.
    Object.defineProperty(state.supplies, 'food', { get: () => foodKcal(this.foods), enumerable: true, configurable: false });
    state.transports ??= state.camels ? { camelo: state.camels } : {};
    delete state.camels;
    state.goods ??= {};
    state.bought ??= {};
    state.markets ??= {};
    state.items ??= { ...START_ITEMS };
    state.hired ??= [];
    state.hiring ??= {};
    // Saves de antes da criação de personagem não têm jogador.
    state.player ??= {
      name: 'Viajante sem nome',
      appearance: defaultAppearance('masculino', { hair: [], beard: [] }),
      attributes: startingAttributes(),
    };
    state.player.equipment ??= { ...START_EQUIPMENT };
    // Saves com personagem feminina, que está fora do jogo por enquanto.
    state.player.appearance = allowedAppearance(state.player.appearance);
    // Saves antigos: a especialidade e a desvantagem saíram do jogo.
    const old = state.player as { specialty?: unknown; drawback?: unknown };
    delete old.specialty;
    delete old.drawback;
    // Itens que saíram do jogo somem do save, e o resto fica. Quem os vestia volta à roupa inicial, se ela estiver na carga.
    for (const id of Object.keys(state.items)) if (!itemById(id)) delete state.items[id];
    for (const { equipment: worn = {} } of this.members)
      for (const slot of Object.keys(worn) as EquipSlot[]) {
        if (itemById(worn[slot])) continue;
        delete worn[slot];
        const basic = START_EQUIPMENT[slot];
        if (basic) equipItem(state.items, worn, basic);
      }
    // Por último: o raio de visão depende da perícia dos membros.
    this.fog.reveal(this.tileX, this.tileY, this.revealRadius);
  }

  /** Sol, lua e alcance da visão agora, já com a perícia Visão da caravana. */
  get sky(): Sky {
    const sky = skyAt(this.state.day, this.world.hour, this.world.moonOffset ?? 0);
    const factor = visionFactor(this.members);
    return { ...sky, vision: sky.vision * factor, visionKm: sky.visionKm * factor };
  }

  /** Raio de visão da caravana agora, em casas: menor à noite, maior com a lua alta e cheia. */
  get visionRadius(): number {
    return this.sky.vision;
  }

  /** Sinais que a caravana avista agora além do raio de visão (luzes, fumaça...). */
  get signals(): SeenSignal[] {
    const sky = this.sky;
    const ctx = { sky, visionKm: sky.visionKm, settlements: this.map.settlements, settlementType: (s: Settlement) => this.settlementType(s) };
    return seenSignals(ctx, this.world.x, this.world.y);
  }

  /** Raio usado para revelar a névoa (nunca menor que a casa da caravana). */
  private get revealRadius(): number {
    return Math.max(MIN_REVEAL, this.visionRadius);
  }

  /** Membros da caravana: o jogador primeiro, depois os contratados. */
  get members(): PlayerData[] {
    return [this.state.player!, ...this.state.hired!];
  }
  /** O jogo acaba quando o jogador morre. */
  get dead(): boolean {
    return isDead(this.state.player!);
  }
  /** Quantas pessoas há na caravana. */
  get crew(): number {
    return this.members.length;
  }
  /** Pessoas contratadas, na ordem em que entraram. */
  get hired(): readonly HiredMember[] {
    return this.state.hired!;
  }
  /** O que a caravana paga por semana aos contratados. */
  get weeklyWages(): number {
    return this.hired.reduce((sum, m) => sum + m.salary, 0);
  }

  // --- Contratação ---

  /** Quem procura trabalho na localidade em que a caravana está. */
  get applicants(): readonly Applicant[] {
    const place = this.cityHere;
    if (!place || this.activity.kind === 'travel') return [];
    const before = this.state.hiring![place.id];
    const now = refreshApplicants(before, this.state.day, place.faction, this.settlementType(place), this.members.map((m) => m.name));
    if (now !== before) {
      this.state.hiring![place.id] = now;
      this.save();
    }
    return now.list;
  }

  /** Por que não dá para contratar este candidato agora, ou null se dá. */
  hireBlock(applicant: Applicant): string | null {
    if (this.crew >= MAX_MEMBERS) return `A caravana já tem ${MAX_MEMBERS} pessoas`;
    if (this.state.money < applicant.salary) return 'Falta dinheiro para a primeira semana';
    return null;
  }

  /** Contrata um candidato daqui, pagando a primeira semana. */
  hire(applicant: Applicant): boolean {
    const list = this.applicants as Applicant[];
    const i = list.indexOf(applicant);
    if (i < 0 || this.hireBlock(applicant)) return false;
    list.splice(i, 1);
    this.state.money = Math.round((this.state.money - applicant.salary) * 100) / 100;
    this.state.hired!.push({ ...applicant, paidUntil: this.state.day + WEEK });
    this.save();
    this.notify();
    return true;
  }

  /** Itens equipáveis soltos na carga. */
  get items(): CargoItems {
    return this.state.items!;
  }

  /** Veste num membro um item da carga; o que estava no campo volta para a carga. */
  equip(member: number, itemId: string): boolean {
    const m = this.members[member];
    const item = itemById(itemId);
    if (!m?.equipment || !item || !fitsBody(item, m.appearance.body) || !equipItem(this.items, m.equipment, itemId)) return false;
    this.save();
    this.notify();
    return true;
  }

  /** Tira o item de um campo do membro e guarda na carga. */
  unequip(member: number, slot: EquipSlot): boolean {
    const worn = this.members[member]?.equipment;
    if (!worn || !unequipSlot(this.items, worn, slot)) return false;
    this.save();
    this.notify();
    return true;
  }

  /** Põe um de cada item equipável e de cada alimento na carga (ferramenta de desenvolvimento). */
  devItems(): void {
    for (const { id } of ITEMS.filter(wearable)) this.items[id] = (this.items[id] ?? 0) + 1;
    for (const id of FOOD_IDS) this.foods[id] = (this.foods[id] ?? 0) + FOODS[id].unit;
    this.save();
    this.notify();
  }

  /** Dá experiência a um membro e devolve quanto ele aproveitou. */
  addXp(member: number, base: number): number {
    const m = this.members[member];
    if (!m) return 0;
    const gain = xpGain(m, base);
    m.xp = (m.xp ?? 0) + gain;
    this.save();
    this.notify();
    return gain;
  }

  /** Confirma os pontos distribuídos. Recusa se passar do que o membro tem. */
  distribute(member: number, draft: Allocation): boolean {
    const m = this.members[member];
    if (!m) return false;
    const left = pointsAvailable(m, draft);
    if (left.attribute < 0 || left.skill < 0) return false;
    const { attributes, skills, spent } = withAllocation(m, draft);
    Object.assign(m, { attributes, skills, spent });
    this.save();
    this.notify();
    return true;
  }

  get supplies(): Supplies {
    return this.state.supplies!;
  }
  /** Alimentos da carga, em kg de cada um. */
  get foods(): FoodStock {
    return this.state.foods!;
  }

  /** Mercadorias de comércio na carga. */
  get goods(): GoodStock {
    return this.state.goods!;
  }

  // --- Mercado ---

  /** Mercado da localidade em que a caravana está parada. */
  get market(): Market | null {
    const place = this.cityHere;
    if (!place || this.activity.kind === 'travel') return null;
    const now = this.state.day + this.world.hour / 24;
    const state = this.state.markets![place.id] ?? { at: now, delta: {} };
    recover(state, now);
    return new Market(place, this.settlementType(place), state, Math.max(...this.members.map((m) => m.attributes.astucia)));
  }

  /** Unidades inteiras de um produto que a caravana tem. */
  holding(p: Product): number {
    if (p.category === 'alimentos') return Math.floor((this.foods[p.food] ?? 0) / p.weight + 1e-9);
    if (p.category === 'suprimentos') return Math.floor(this.supplies[p.stock] / SUPPLY_UNIT[p.stock] + 1e-9);
    if (p.category === 'comercio') return this.goods[p.good] ?? 0;
    if (p.category === 'transportes') return this.transports[p.transport] ?? 0;
    return this.items[p.id] ?? 0;
  }

  /** Preço médio, por unidade, do que a caravana comprou deste produto e ainda tem; null se nada foi comprado. */
  averagePaid(p: Product): number | null {
    const units = Math.min(this.state.bought![p.id]?.units ?? 0, this.owned(p));
    return units > 0 ? this.state.bought![p.id].total / this.state.bought![p.id].units : null;
  }
  /** Unidades na carga e no corpo dos membros. */
  private owned(p: Product): number {
    return this.holding(p) + this.members.reduce((n, m) => n + Object.values(m.equipment ?? {}).filter((id) => id === p.id).length, 0);
  }
  /** Tira do registro de compras o que já foi vendido, gasto ou jogado fora. A média das que ficam não muda. */
  private trimBought(): void {
    const bought = this.state.bought!;
    for (const [id, { units, total }] of Object.entries(bought)) {
      const p = productById(id);
      const left = p ? Math.min(units, this.owned(p)) : 0;
      if (left <= 0) delete bought[id];
      else if (left < units) bought[id] = { units: left, total: (total * left) / units };
    }
  }

  private change(p: Product, n: number): void {
    const put = <K extends string>(box: Partial<Record<K, number>>, key: K, amount: number) => {
      const left = (box[key] ?? 0) + amount;
      if (left > 1e-9) box[key] = left;
      else delete box[key];
    };
    if (p.category === 'alimentos') put(this.foods, p.food, n * p.weight);
    else if (p.category === 'suprimentos') this.supplies[p.stock] = Math.max(0, this.supplies[p.stock] + n * SUPPLY_UNIT[p.stock]);
    else if (p.category === 'comercio') put(this.goods, p.good, n);
    else if (p.category === 'transportes') put(this.transports, p.transport, n);
    else put(this.items, p.id, n);
  }

  /** Equipamento em produção: ninguém da caravana tem ainda o desenho dele no corpo. */
  isWip(p: Product): boolean {
    return p.category === 'equipamentos' && this.members.every((m) => inProgress(itemById(p.id)!, m.appearance.body));
  }

  /** Quantos deste produto ainda cabem na caravana, sem contar dinheiro nem estoque. O que está em produção não se compra. */
  room(p: Product): number {
    if (this.isWip(p)) return 0;
    if (p.category !== 'transportes') return Infinity;
    // Cada carroça precisa de um animal só dela.
    if (TRANSPORTS[p.transport].kind === 'cart') return this.freeAnimals;
    if (TRANSPORTS[p.transport].kind === 'herd') return Infinity;
    return Math.max(0, MAX_TRANSPORTS - transportCount(this.transports));
  }
  /** Quantos deste produto podem ser vendidos agora: animal que puxa carroça fica. */
  sellable(p: Product): number {
    const have = this.holding(p);
    return p.category === 'transportes' && TRANSPORTS[p.transport].kind === 'animal' ? Math.min(have, this.freeAnimals) : have;
  }
  /** Animais sem carroça. */
  private get freeAnimals(): number {
    return Math.max(0, countKind(this.transports, 'animal') - countKind(this.transports, 'cart'));
  }

  /** Compra (n > 0) ou vende (n < 0) no mercado daqui. Recusa se faltar dinheiro, estoque ou produto. */
  trade(id: string, n: number, shop?: ShopId): boolean {
    const { market } = this;
    if (!market || !this.exchange(market, id, n, shop)) return false;
    this.state.markets![market.place.id] = market.state;
    this.save();
    this.notify();
    return true;
  }

  /** Uma compra ou venda, sem salvar. */
  private exchange(market: Market, id: string, n: number, shop?: ShopId): boolean {
    const p = productById(id);
    const offer = p && market.offer(p, shop);
    if (offer && n > offer.stock) return false;
    if (!offer || !Number.isInteger(n) || n === 0) return false;
    if (n > 0 ? n > Math.min(this.room(p), market.affordable(offer, this.state.money)) : -n > this.sellable(p)) return false;
    const value = n > 0 ? -market.buyTotal(offer, n) : market.sellTotal(offer, -n);
    this.state.money = Math.round((this.state.money + value) * 100) / 100;
    // Antes de somar a compra, sai do registro o que já foi gasto na viagem.
    if (n > 0) this.trimBought();
    this.change(p, n);
    if (n > 0) {
      const { units, total } = this.state.bought![id] ?? { units: 0, total: 0 };
      this.state.bought![id] = { units: units + n, total: total - value };
    } else this.trimBought();
    market.move(id, -n);
    return true;
  }

  /**
   * Fecha um negócio inteiro: entrega tudo de `give` e leva tudo de `take`, ou não muda nada. O que você
   * entrega entra primeiro, então o dinheiro da venda já paga a compra. Com `dry`, só diz se daria certo.
   */
  barter(give: Basket, take: Basket, dry = false, shop?: ShopId): boolean {
    const { market } = this;
    const steps = [...Object.entries(give).map(([id, n]) => [id, -n] as const), ...Object.entries(take).map(([id, n]) => [id, n] as const)];
    if (!market || !steps.length) return false;
    const boxes: Record<string, number>[] = [this.foods, this.supplies as unknown as Record<string, number>, this.goods, this.transports, this.items, market.state.delta];
    const before = { money: this.state.money, bought: { ...this.state.bought }, boxes: boxes.map((box) => ({ ...box })) };
    const ok = steps.every(([id, n]) => this.exchange(market, id, n, shop));
    if (!ok || dry) {
      this.state.money = before.money;
      this.state.bought = before.bought;
      boxes.forEach((box, i) => putBack(box, before.boxes[i]));
      return ok;
    }
    this.state.markets![market.place.id] = market.state;
    this.save();
    this.notify();
    return true;
  }

  // --- Carga ---

  /** Quantos transportes há de cada tipo. */
  get transports(): TransportCount {
    return this.state.transports!;
  }
  /** Peso da carga e o máximo que a caravana aguenta, em kg. */
  get cargo(): { weight: number; limit: number } {
    return { weight: cargoWeight(this.supplies, this.foods, this.items, this.goods), limit: cargoLimit(this.members, this.transports, this.supplies.fuel > 0) };
  }
  /** Parte da velocidade que o peso da carga deixa: 1 sem excesso, 0 se não dá para andar. */
  get loadPace(): number {
    const { weight, limit } = this.cargo;
    return paceWith(weight, limit);
  }
  /** Velocidade da caravana sem excesso de peso, em km/h: a do mais lento, entre gente a pé e transportes. */
  get kmh(): number {
    return caravanSpeed(
      this.members.map((m) => m.attributes.reflexos),
      this.transports,
      this.supplies.fuel > 0,
    );
  }
  /** Ritmo da viagem em relação à velocidade de referência do mapa: junta a caravana e o peso. */
  get pace(): number {
    return this.loadPace * (this.kmh / BASE_KMH);
  }
  /** O que a caça e a coleta trazem por dia, em kg. Sem animais, ninguém perde tempo juntando feno. */
  get gathered(): { food: number; hay: number } {
    const { food, hay } = gatheredPerDay(this.members);
    return { food, hay: countKind(this.transports, 'animal') + countKind(this.transports, 'herd') > 0 ? hay : 0 };
  }
  /** O que a caravana gasta por dia de viagem. */
  get dailyUse(): Supplies {
    return this.consumptionFor(24, 24 * BASE_KMH * this.pace);
  }

  /** Joga fora unidades de um suprimento, começando pela que já está aberta. */
  discardSupply(key: StockKey, units: number): boolean {
    if (!(units > 0) || this.supplies[key] <= 0) return false;
    this.supplies[key] = Math.max(0, supplyUnits(key, this.supplies[key]) - units) * SUPPLY_UNIT[key];
    this.save();
    this.notify();
    return true;
  }

  /** Joga fora unidades de um alimento. */
  discardFood(id: FoodId, units: number): boolean {
    const have = this.foods[id] ?? 0;
    if (!(units > 0) || have <= 0) return false;
    const left = have - units * FOODS[id].unit;
    if (left > 1e-9) this.foods[id] = left;
    else delete this.foods[id];
    this.save();
    this.notify();
    return true;
  }

  /** Joga fora unidades de uma mercadoria. */
  discardGood(id: GoodId, units: number): boolean {
    const have = this.goods[id] ?? 0;
    if (!(id in GOODS) || !(units > 0) || have <= 0) return false;
    if (units >= have) delete this.goods[id];
    else this.goods[id] = have - units;
    this.save();
    this.notify();
    return true;
  }

  /** Joga fora itens soltos da carga. */
  discardItem(id: string, count: number): boolean {
    const have = this.items[id] ?? 0;
    if (!Number.isInteger(count) || count <= 0 || have <= 0) return false;
    if (count >= have) delete this.items[id];
    else this.items[id] = have - count;
    this.save();
    this.notify();
    return true;
  }

  // --- Planejador de viagem ---

  /** Modo planejador: clicar no mapa marca paradas em vez de mover a caravana. */
  planning = false;
  /** Paradas marcadas, em ordem. */
  stops: [number, number][] = [];
  /** Trechos calculados entre as paradas (a partir de onde a caravana está). */
  legs: PlanLeg[] = [];

  setPlanning(on: boolean): void {
    if (on === this.planning) return;
    this.planning = on;
    this.notify();
  }

  /** Marca a próxima parada. Recusa se não houver caminho até ela. */
  addStop(x: number, y: number): PlanResult {
    if (!inBounds(x, y)) return { ok: false, reason: 'intransitavel' };
    const from = this.stops.length ? this.stops[this.stops.length - 1] : ([this.tileX, this.tileY] as [number, number]);
    if (from[0] === x && from[1] === y) return { ok: false, reason: 'aqui' };
    const leg = this.makeLeg(from, [x, y]);
    if (!leg) return { ok: false, reason: 'sem-caminho' };
    this.stops.push([x, y]);
    this.legs.push(leg);
    this.notify();
    return { ok: true };
  }

  undoStop(): void {
    if (!this.stops.length) return;
    this.stops.pop();
    this.legs.pop();
    this.notify();
  }

  clearPlan(): void {
    this.stops = [];
    this.legs = [];
    this.notify();
  }

  /** Segue o plano inteiro: os trechos viram uma viagem só. */
  startPlan(): TravelResult {
    if (!this.stops.length) return { ok: false, reason: 'aqui' };
    // Recalcula a partir de onde a caravana está agora (ela pode ter andado enquanto planejava).
    this.replan();
    if (this.legs.length !== this.stops.length) return { ok: false, reason: 'sem-caminho' };
    if (this.pace <= 0) return { ok: false, reason: 'peso' };
    const tiles: [number, number][] = [[this.tileX, this.tileY]];
    const bends = [0];
    for (const leg of this.legs) {
      const base = tiles.length - 1;
      const legBends = leg.path.bends ?? leg.path.tiles.map((_, i) => i);
      for (const b of legBends.slice(1)) bends.push(base + b);
      tiles.push(...leg.path.tiles.slice(1));
    }
    const path: Path = { tiles, hours: this.legs.reduce((h, l) => h + l.hours, 0), bends };
    // Parte do ponto exato onde a caravana está, sem pular para o centro da casa.
    path.start = [this.world.x, this.world.y];
    this.activity = { kind: 'travel', path, seg: 0, progress: 0 };
    this.state.location = 'viagem';
    this.stops = [];
    this.legs = [];
    this.planning = false;
    this.notify();
    return { ok: true, hours: path.hours / this.pace };
  }

  /** Distância, tempo, chegada e suprimentos do plano atual. */
  get planSummary(): PlanSummary {
    const pace = this.pace;
    const legs = this.legs.map((l) => ({ ...l, hours: l.hours / (pace || 1) }));
    const hours = legs.reduce((h, l) => h + l.hours, 0);
    const km = legs.reduce((k, l) => k + l.km, 0);
    const end = this.world.hour + hours;
    return {
      legs,
      km,
      hours,
      pace: this.loadPace,
      arrivalDay: this.state.day + Math.floor(end / 24),
      arrivalHour: end % 24,
      need: this.consumptionFor(hours, km),
      have: this.supplies,
    };
  }

  private consumptionFor(hours: number, km: number): Supplies {
    const use = consumption(hours, this.crew, this.transports, km);
    // A água da comida diminui o que as pessoas bebem, não o que os animais bebem.
    const animals = (transportUse(this.transports, 'water') * hours) / 24;
    const inFood = Math.min(use.food, foodKcal(this.foods)) * waterPerKcal(this.foods);
    use.water = animals + Math.max(0, use.water - animals - inFood);
    return use;
  }

  private replan(): void {
    const stops = this.stops;
    this.stops = [];
    this.legs = [];
    let from: [number, number] = [this.tileX, this.tileY];
    for (const to of stops) {
      if (to[0] === from[0] && to[1] === from[1]) continue;
      const leg = this.makeLeg(from, to);
      if (!leg) break;
      this.stops.push(to);
      this.legs.push(leg);
      from = to;
    }
  }

  private makeLeg(from: [number, number], to: [number, number]): PlanLeg | null {
    const path = findPath(this.map, from, to, () => true);
    if (!path) return null;
    const place = settlementAt(to[0], to[1]);
    return { to, place: place && this.fog.isExplored(to[0], to[1]) ? place.name : null, path, km: path.hours * BASE_KMH, hours: path.hours };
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
    return total / (this.pace || 1);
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
    if (x === this.tileX && y === this.tileY) return { ok: false, reason: 'aqui' };
    const path = findPath(this.map, [this.tileX, this.tileY], [x, y], () => true);
    if (!path) return { ok: false, reason: 'sem-caminho' };
    if (this.pace <= 0) return { ok: false, reason: 'peso' };
    // Parte do ponto exato onde a caravana está, sem pular para o centro da casa
    // (senão o mapa, que segue a caravana, dá um tranco ao trocar de destino).
    path.start = [this.world.x, this.world.y];
    this.activity = { kind: 'travel', path, seg: 0, progress: 0 };
    this.state.location = 'viagem';
    this.notify();
    return { ok: true, hours: path.hours / this.pace };
  }

  /** Esperando sem prazo: o tempo corre com a caravana parada até o jogador mandar parar. */
  get waiting(): boolean {
    return this.activity.kind === 'wait' && this.activity.remaining === Infinity;
  }

  /** Liga ou desliga a espera sem prazo. */
  toggleWait(): void {
    if (this.waiting) this.stop();
    else this.wait(Infinity, 'Esperando');
  }

  /** Espera ou acampa: o relógio anda sem a caravana sair do lugar (Infinity = até parar). */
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

  /**
   * Névoa de verdade enquanto o mapa está revelado pelo painel de desenvolvimento: o save
   * grava esta, então revelar o mapa para testar não estraga a exploração da partida.
   */
  private realFog: Fog | null = null;

  /** Revela o mapa todo só nesta sessão (ferramenta de desenvolvimento; não vai para o save). */
  revealAll(): void {
    this.realFog ??= Fog.decode(this.map.width, this.map.height, this.fog.encode());
    this.fog.bits.fill(255);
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
    if (this.paused || this.dead) return;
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
    while (budget > 0 && !this.dead && a.seg < tiles.length - 1) {
      const [ax, ay] = tiles[a.seg];
      const [bx, by] = tiles[a.seg + 1];
      // O peso pode mudar no caminho: a caça pesa, e sem combustível os veículos param de ajudar.
      const { pace } = this;
      if (pace <= 0) {
        this.say(TOO_HEAVY);
        this.stop();
        return;
      }
      const segHours = stepHours(ax, ay, bx, by) / pace;
      const need = (1 - a.progress) * segHours;
      if (budget >= need) {
        budget -= need;
        this.advanceClock(need, need * pace * BASE_KMH);
        a.seg++;
        a.progress = 0;
        [this.world.x, this.world.y] = smoothPosition(a.path, a.seg, 0);
        this.enterTile(bx, by);
      } else {
        a.progress += budget / segHours;
        this.advanceClock(budget, budget * pace * BASE_KMH);
        budget = 0;
        [this.world.x, this.world.y] = smoothPosition(a.path, a.seg, a.progress);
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
    this.world.explored = (this.realFog ?? this.fog).encode();
    this.trimBought();
    this.persist(this.state);
  }

  private settle(): void {
    this.state.location = this.cityHere?.id ?? 'deserto';
    if (!this.cityHere || this.dead) return;
    this.save();
    this.checkpoint(this.state);
  }

  private advanceClock(hours: number, km = 0): void {
    this.useSupplies(hours, km);
    this.world.hour += hours;
    while (this.world.hour >= 24) {
      this.world.hour -= 24;
      this.state.day++;
      this.save();
    }
    // Ao amanhecer ou com a lua subindo, o raio cresce mesmo com a caravana parada.
    this.revealAround();
  }

  /** Revela a névoa em volta da caravana (e na névoa de verdade, se o mapa estiver revelado). */
  private revealAround(): void {
    this.realFog?.reveal(this.world.x, this.world.y, this.revealRadius);
    if (this.fog.reveal(this.world.x, this.world.y, this.revealRadius) > 0) this.fogVersion++;
  }

  private enterTile(x: number, y: number): void {
    this.revealAround();
    const place = settlementAt(x, y);
    if (!place) return;
    if (!this.world.visitedCities.includes(place.id)) {
      this.world.visitedCities.push(place.id);
      this.say(`Você chegou a ${place.name} pela primeira vez.`);
    }
  }

  /**
   * Soma o que a caça e a coleta trazem (andando ou esperando, como no Caravaneer 2) e gasta comida,
   * água e feno pelo tempo que passou, e combustível pela distância. Faltar comida ou água
   * avisa uma vez e afeta a moral, o peso e a saúde.
   */
  private useSupplies(hours: number, km: number): void {
    const s = this.supplies;
    const found = this.gathered;
    const hadFood = s.food > 0;
    if (found.food > 0) for (const id of HUNTED) this.foods[id] = (this.foods[id] ?? 0) + (found.food * hours) / 24 / HUNTED.length;
    const use = this.consumptionFor(hours, km);
    const day = {
      fed: use.food > 0 ? Math.min(1, s.food / use.food) : 1,
      watered: use.water > 0 ? Math.min(1, s.water / use.water) : 1,
      taste: averageTaste(this.foods),
      resting: this.activity.kind === 'wait',
    };
    for (const m of this.members) this.passTime(m, hours / 24, day);
    if (hadFood && s.food <= use.food) this.say(RAN_OUT.food!);
    eat(this.foods, use.food);
    for (const k of ['water', 'hay', 'fuel'] as const) {
      // Vale o que havia antes de juntar mais: senão o aviso se repetiria a cada instante.
      const had = s[k] > 0;
      s[k] = Math.max(0, s[k] + ((k === 'hay' ? found.hay : 0) * hours) / 24 - use[k]);
      if (had && s[k] <= 0) this.say(RAN_OUT[k] ?? 'Um suprimento acabou!');
    }
  }

  private passTime(m: PlayerData, days: number, day: DayConditions): void {
    const wasThin = isThin(m);
    changeStatus(m, 'moral', moralePerDay(day) * days);
    const cause = liveThrough(m, days, day);
    if (!wasThin && isThin(m)) this.say(`${m.name} emagreceu demais e começou a perder saúde.`);
    if (!cause) return;
    if (m !== this.state.player) {
      this.bury(m, cause);
      return;
    }
    this.state.death = cause;
    this.activity = { kind: 'idle' };
    this.save();
  }

  /** Um contratado morreu: o que ele vestia volta para a carga, e a moral dos outros cai. */
  private bury(m: PlayerData, cause: DeathCause): void {
    this.state.hired = this.state.hired!.filter((h) => h !== m);
    for (const slot of Object.keys(m.equipment ?? {}) as EquipSlot[]) unequipSlot(this.items, m.equipment!, slot);
    for (const other of this.members) changeStatus(other, 'moral', MORALE_DEATH);
    this.say(`${m.name} morreu de ${cause}.`);
    this.save();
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
  // Só em desenvolvimento: permite inspecionar o jogo pelo console (window.__sessao).
  if (import.meta.env.DEV) (globalThis as { __sessao?: WorldSession | null }).__sessao = s;
};
export const getActiveSession = () => active;
