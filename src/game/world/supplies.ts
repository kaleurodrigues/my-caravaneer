import { transportUse, type TransportCount } from '../items/transports';

/**
 * Suprimentos que a caravana carrega. Comida, água e feno são gastos com o tempo,
 * e combustível com a distância; remédios e eletricidade por enquanto só aparecem (ganham uso
 * com doenças e aparelhos).
 */
export interface Supplies {
  /** Comida das pessoas, em calorias (a soma dos alimentos da carga). */
  food: number;
  /** Água, em litros (pessoas e animais). */
  water: number;
  /** Feno dos animais, em kg. */
  hay: number;
  /** Remédios, em unidades. */
  medicine: number;
  /** Combustível, em litros. */
  fuel: number;
  /** Eletricidade, em kWh. */
  electricity: number;
}

export type SupplyKey = keyof Supplies;

const NONE: Supplies = { food: 0, water: 0, hay: 0, medicine: 0, fuel: 0, electricity: 0 };

/** Calorias que uma pessoa gasta por dia, como no Caravaneer 2. */
export const PERSON_KCAL = 2000;

/** Consumo por dia de cada pessoa, como no Caravaneer 2. */
export const PERSON_PER_DAY: Supplies = { ...NONE, food: PERSON_KCAL, water: 2.35 };

/**
 * Com o que um jogo novo começa: uma pessoa a pé, sem transporte. Junto com os itens iniciais,
 * cabe na carga de quem tem os atributos no valor inicial. A comida fica em START_FOODS.
 */
export const START_SUPPLIES: Supplies = { ...NONE, water: 12 };

/** Completa os suprimentos de saves antigos (que não tinham alguns recursos). */
export function withDefaults(s: Partial<Supplies> | undefined): Supplies {
  return { ...START_SUPPLIES, ...(s ?? {}) };
}

/** Quanto a caravana gasta em `hours` horas, andando `km` (0 = parada). `extra` é o gasto a mais por dia (desvantagens). */
export function consumption(hours: number, crew: number, transports: TransportCount, extra: Partial<Supplies> = {}, km = 0): Supplies {
  const days = hours / 24;
  const out = { ...NONE };
  for (const k of Object.keys(out) as SupplyKey[]) out[k] = (crew * PERSON_PER_DAY[k] + (extra[k] ?? 0)) * days;
  out.hay += transportUse(transports, 'hay') * days;
  out.water += transportUse(transports, 'water') * days;
  out.fuel += (transportUse(transports, 'fuel') * km) / 100;
  return out;
}
