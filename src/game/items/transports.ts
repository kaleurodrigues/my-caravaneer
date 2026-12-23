/**
 * Transportes da caravana, com os números do planejamento (referência: Caravaneer 2; os preços são nossos).
 * Uma carroça precisa de um animal e conta junto com ele como um transporte só.
 */
interface Base {
  name: string;
  plural: string;
  /** Preço médio, em moedas. */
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
interface Cart extends Base {
  kind: 'cart';
}
interface Vehicle extends Base {
  kind: 'vehicle';
  /** Litros de combustível em 100 km. */
  fuel: number;
}
export type Transport = Animal | Cart | Vehicle;

export const TRANSPORT_IDS = ['burro', 'boi', 'cavalo', 'camelo', 'carroca-pequena', 'carroca-media', 'carroca-grande', 'carro-leve', 'carro-grande'] as const;
export type TransportId = (typeof TRANSPORT_IDS)[number];
/** Quantos há de cada tipo. */
export type TransportCount = Partial<Record<TransportId, number>>;

export const TRANSPORTS: Record<TransportId, Transport> = {
  burro: { kind: 'animal', name: 'Burro', plural: 'Burros', price: 300, load: 50, hay: 3, water: 6 },
  boi: { kind: 'animal', name: 'Boi de carga', plural: 'Bois de carga', price: 420, load: 80, hay: 6, water: 10 },
  cavalo: { kind: 'animal', name: 'Cavalo', plural: 'Cavalos', price: 700, load: 120, hay: 5.5, water: 11 },
  camelo: { kind: 'animal', name: 'Camelo', plural: 'Camelos', price: 1200, load: 190, hay: 5, water: 6 },
  'carroca-pequena': { kind: 'cart', name: 'Carroça pequena', plural: 'Carroças pequenas', price: 250, load: 150 },
  'carroca-media': { kind: 'cart', name: 'Carroça média', plural: 'Carroças médias', price: 600, load: 300 },
  'carroca-grande': { kind: 'cart', name: 'Carroça grande', plural: 'Carroças grandes', price: 1100, load: 450 },
  'carro-leve': { kind: 'vehicle', name: 'Carro leve', plural: 'Carros leves', price: 6000, load: 600, fuel: 7 },
  'carro-grande': { kind: 'vehicle', name: 'Carro grande', plural: 'Carros grandes', price: 15000, load: 1600, fuel: 10 },
};

/** Por quanto a carroça multiplica o que o animal carrega. */
export const CART_FACTOR = 3;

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
  const carts = loads(counts, 'cart');
  // best[j]: o melhor ganho com os animais já vistos e as j maiores carroças.
  let best = Array<number>(carts.length + 1).fill(0);
  for (const animal of loads(counts, 'animal')) {
    const next = [0];
    carts.forEach((cart, j) => next.push(Math.max(best[j + 1], next[j], best[j] + Math.min(CART_FACTOR * animal, cart) - animal)));
    best = next;
  }
  return best[carts.length];
}

/** Quanto todos os transportes levam, em kg. Sem combustível, os veículos não ajudam. */
export const transportsLoad = (counts: TransportCount, fuelled = true): number =>
  total(loads(counts, 'animal')) + cartGain(counts) + (fuelled ? total(loads(counts, 'vehicle')) : 0);
