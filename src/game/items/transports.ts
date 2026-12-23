/**
 * Transportes da caravana, com os números do planejamento (referência: Caravaneer 2; os preços são nossos).
 * Uma carroça precisa de um animal e conta junto com ele como um transporte só.
 */
interface Base {
  name: string;
  plural: string;
  /** Preço médio, em dinheiro. */
  price: number;
  /** Quanto carrega sozinho, em kg. Numa carroça, o máximo que ela leva, por mais forte que seja o animal. */
  load: number;
}
interface Animal extends Base {
  kind: 'animal';
  /** Feno por dia, em kg. */
  hay: number;
  /** Água por dia, em litros. */
  water: number;
}
/** Animal de criação: não carrega nada nem puxa carroça, só come e bebe. Não conta no limite de transportes. */
interface Herd extends Base {
  kind: 'herd';
  load: 0;
  hay: number;
  water: number;
}
interface Cart extends Base {
  kind: 'cart';
  /** Por quanto multiplica o que o animal carrega, quando não é o normal. */
  factor?: number;
}
interface Vehicle extends Base {
  kind: 'vehicle';
  /** Litros de combustível em 100 km. */
  fuel: number;
}
export type Transport = Animal | Herd | Cart | Vehicle;

export const TRANSPORT_IDS = [
  ...['burro', 'boi', 'cavalo', 'camelo', 'ovelha', 'cabra'],
  ...['carroca-pequena', 'carroca-media', 'carroca-grande', 'carroca-fibra', 'vagao-metal'],
  ...['carro-leve', 'carro-grande', 'caminhao'],
] as const satisfies string[];
export type TransportId = (typeof TRANSPORT_IDS)[number];
/** Quantos há de cada tipo. */
export type TransportCount = Partial<Record<TransportId, number>>;

export const TRANSPORTS: Record<TransportId, Transport> = {
  burro: { kind: 'animal', name: 'Burro', plural: 'Burros', price: 300, load: 50, hay: 3, water: 6 },
  boi: { kind: 'animal', name: 'Boi de carga', plural: 'Bois de carga', price: 420, load: 80, hay: 6, water: 10 },
  cavalo: { kind: 'animal', name: 'Cavalo', plural: 'Cavalos', price: 700, load: 120, hay: 5.5, water: 11 },
  camelo: { kind: 'animal', name: 'Camelo', plural: 'Camelos', price: 1200, load: 190, hay: 5, water: 6 },
  ovelha: { kind: 'herd', name: 'Ovelha', plural: 'Ovelhas', price: 120, load: 0, hay: 2.5, water: 5 },
  cabra: { kind: 'herd', name: 'Cabra', plural: 'Cabras', price: 90, load: 0, hay: 2, water: 3.5 },
  'carroca-pequena': { kind: 'cart', name: 'Carroça pequena', plural: 'Carroças pequenas', price: 250, load: 150 },
  'carroca-media': { kind: 'cart', name: 'Carroça média', plural: 'Carroças médias', price: 600, load: 300 },
  'carroca-grande': { kind: 'cart', name: 'Carroça grande', plural: 'Carroças grandes', price: 1100, load: 450 },
  'carroca-fibra': { kind: 'cart', name: 'Carroça de fibra', plural: 'Carroças de fibra', price: 900, load: 200, factor: 3.5 },
  'vagao-metal': { kind: 'cart', name: 'Vagão de metal', plural: 'Vagões de metal', price: 3000, load: 1000 },
  'carro-leve': { kind: 'vehicle', name: 'Carro leve', plural: 'Carros leves', price: 50000, load: 600, fuel: 7 },
  'carro-grande': { kind: 'vehicle', name: 'Carro grande', plural: 'Carros grandes', price: 240000, load: 1600, fuel: 10 },
  caminhao: { kind: 'vehicle', name: 'Caminhão', plural: 'Caminhões', price: 800000, load: 12000, fuel: 43 },
};

/** Por quanto a carroça multiplica o que o animal carrega; a de fibra, mais leve, multiplica por mais. */
export const CART_FACTOR = 3;
export const cartFactor = (id: TransportId): number => {
  const t = TRANSPORTS[id];
  return (t.kind === 'cart' && t.factor) || CART_FACTOR;
};

export const countKind = (counts: TransportCount, kind: Transport['kind']): number =>
  TRANSPORT_IDS.reduce((n, id) => n + (TRANSPORTS[id].kind === kind ? (counts[id] ?? 0) : 0), 0);
/** Lugares ocupados no limite da caravana: a carroça vai junto com o animal que a puxa. */
export const transportCount = (counts: TransportCount): number => countKind(counts, 'animal') + countKind(counts, 'vehicle');

/** Soma de um consumo (feno, água ou combustível) de todos os transportes. */
export function transportUse(counts: TransportCount, what: 'hay' | 'water' | 'fuel'): number {
  return TRANSPORT_IDS.reduce((n, id) => {
    const use = { hay: 0, water: 0, fuel: 0, ...TRANSPORTS[id] };
    return n + (counts[id] ?? 0) * use[what];
  }, 0);
}

/** Carga de cada um, do maior para o menor. */
const loads = (counts: TransportCount, kind: Transport['kind']): number[] =>
  TRANSPORT_IDS.filter((id) => TRANSPORTS[id].kind === kind)
    .flatMap((id) => Array<number>(counts[id] ?? 0).fill(TRANSPORTS[id].load))
    .sort((a, b) => b - a);
const total = (list: number[]) => list.reduce((a, b) => a + b, 0);

/**
 * Quanto as carroças somam à carga dos animais, em kg, atreladas da melhor forma: carroça maior no
 * animal mais forte, pulando um animal quando rende mais atrelar outro.
 */
export function cartGain(counts: TransportCount): number {
  const carts = TRANSPORT_IDS.filter((id) => TRANSPORTS[id].kind === 'cart')
    .flatMap((id) => Array<{ load: number; factor: number }>(counts[id] ?? 0).fill({ load: TRANSPORTS[id].load, factor: cartFactor(id) }))
    .sort((a, b) => b.load - a.load);
  // best[j]: o melhor ganho com os animais já vistos e as j maiores carroças.
  let best = Array<number>(carts.length + 1).fill(0);
  for (const animal of loads(counts, 'animal')) {
    const next = [0];
    carts.forEach((cart, j) => next.push(Math.max(best[j + 1], next[j], best[j] + Math.max(0, Math.min(cart.factor * animal, cart.load) - animal))));
    best = next;
  }
  return best[carts.length];
}

/** Quanto todos os transportes levam, em kg. Sem combustível, os veículos não ajudam. */
export const transportsLoad = (counts: TransportCount, fuelled = true): number =>
  total(loads(counts, 'animal')) + cartGain(counts) + (fuelled ? total(loads(counts, 'vehicle')) : 0);

/**
 * Velocidade de cada transporte, em km/h, e quantas pessoas leva (números do Caravaneer 2).
 * Animal de criação não leva ninguém; cada animal de carga leva uma pessoa.
 */
export const TRANSPORT_SPEED: Record<TransportId, number | null> = {
  burro: 5,
  boi: 3,
  cavalo: 12,
  camelo: 6,
  ovelha: 3.5,
  cabra: 4,
  'carroca-pequena': null,
  'carroca-media': null,
  'carroca-grande': null,
  'carroca-fibra': null,
  'vagao-metal': null,
  'carro-leve': 22,
  'carro-grande': 19,
  caminhao: 16,
};
const SEATS: Partial<Record<TransportId, number>> = { 'carro-leve': 1, 'carro-grande': 3, caminhao: 32 };
/** A pé: 3 km/h mais meio por ponto de Reflexos, até 8. */
export const walkSpeed = (reflexos: number): number => Math.min(8, 3 + reflexos / 2);

/**
 * Velocidade da caravana, em km/h: a do mais lento. Quem tem montaria ou lugar num veículo anda no ritmo
 * dele (os mais lentos a pé montam primeiro); quem sobra vai a pé. Veículo sem combustível fica de fora.
 */
export function caravanSpeed(reflexes: readonly number[], counts: TransportCount, fuelled = true): number {
  const used = TRANSPORT_IDS.filter((id) => (counts[id] ?? 0) > 0 && TRANSPORT_SPEED[id] !== null && (fuelled || TRANSPORTS[id].kind !== 'vehicle'));
  const seats = used.reduce((n, id) => n + (TRANSPORTS[id].kind === 'herd' ? 0 : (counts[id] ?? 0) * (SEATS[id] ?? 1)), 0);
  const onFoot = reflexes
    .map(walkSpeed)
    .sort((a, b) => a - b)
    .slice(seats);
  return Math.min(...used.map((id) => TRANSPORT_SPEED[id]!), ...onFoot, ...(used.length || onFoot.length ? [] : [walkSpeed(0)]));
}
