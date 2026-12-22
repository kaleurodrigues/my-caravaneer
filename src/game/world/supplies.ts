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

/** Recursos que o tempo gasta (os que o planejador de viagem mostra). */
export const CONSUMED: SupplyKey[] = ['food', 'water', 'hay'];

const NONE: Supplies = { food: 0, water: 0, hay: 0, medicine: 0, fuel: 0, electricity: 0 };

/** Calorias que uma pessoa gasta por dia, como no Caravaneer 2. */
export const PERSON_KCAL = 2000;
/**
 * Calorias por kg da comida. Por enquanto há uma só, uma ração seca de viagem; com os tipos
 * de comida, cada um terá o seu valor.
 */
export const FOOD_KCAL = 3500;

/** Consumo por dia de cada pessoa e de cada camelo. */
export const PERSON_PER_DAY: Supplies = { ...NONE, food: PERSON_KCAL / FOOD_KCAL, water: 2.4 };
export const CAMEL_PER_DAY: Supplies = { ...NONE, hay: 4, water: 8 };

/**
 * Com o que um jogo novo começa: uma pessoa a pé, sem transporte. Junto com os itens iniciais,
 * cabe na carga de quem tem os atributos no valor inicial.
 */
export const START_SUPPLIES: Supplies = { ...NONE, food: 3, water: 12 };
export const START_CAMELS = 0;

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
