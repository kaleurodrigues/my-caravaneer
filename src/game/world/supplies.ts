/**
 * Suprimentos que a caravana carrega. Comida, água e feno já são gastos com o tempo;
 * remédios, combustível e eletricidade por enquanto só aparecem (ganham uso com doenças,
 * veículos e aparelhos).
 */
export interface Supplies {
  /** Comida das pessoas, em kg. */
  food: number;
  /** Água, em litros (pessoas e animais). */
  water: number;
  /** Feno dos camelos, em kg. */
  hay: number;
  /** Remédios, em unidades. */
  medicine: number;
  /** Combustível, em litros. */
  fuel: number;
  /** Eletricidade, em kWh. */
  electricity: number;
}

export type SupplyKey = keyof Supplies;

/** Recursos que o tempo gasta (os que o planejador de viagem mostra). */
export const CONSUMED: SupplyKey[] = ['food', 'water', 'hay'];

const NONE: Supplies = { food: 0, water: 0, hay: 0, medicine: 0, fuel: 0, electricity: 0 };

/** Consumo por dia de cada pessoa e de cada camelo. */
export const PERSON_PER_DAY: Supplies = { ...NONE, food: 1, water: 4 };
export const CAMEL_PER_DAY: Supplies = { ...NONE, hay: 4, water: 8 };

/** Com o que um jogo novo começa. */
export const START_SUPPLIES: Supplies = { ...NONE, food: 30, water: 300, hay: 100 };
export const START_CAMELS = 3;

/** Completa os suprimentos de saves antigos (que não tinham alguns recursos). */
export function withDefaults(s: Partial<Supplies> | undefined): Supplies {
  return { ...START_SUPPLIES, ...(s ?? {}) };
}

/** Quanto a caravana gasta em `hours` horas, viajando ou parada. `extra` é o gasto a mais por dia (desvantagens). */
export function consumption(hours: number, crew: number, camels: number, extra: Partial<Supplies> = {}): Supplies {
  const days = hours / 24;
  const out = { ...NONE };
  for (const k of Object.keys(out) as SupplyKey[]) {
    out[k] = (crew * PERSON_PER_DAY[k] + camels * CAMEL_PER_DAY[k] + (extra[k] ?? 0)) * days;
  }
  return out;
}
