/** Quanto a moral muda por dia. */
export const MORALE_PER_DAY = {
  /** Parado, com comida e água. */
  rest: 3,
  /** A cada ponto de sabor da comida: a melhor (+10) dá uns 3 por dia. */
  taste: 1 / 3,
  noFood: -8,
  noWater: -15,
};

/** Moral que cada um perde quando alguém da caravana morre. */
export const MORALE_DEATH = -10;

export interface DayConditions {
  /** Parte da comida e da água necessárias que a pessoa teve, de 0 a 1. */
  fed: number;
  watered: number;
  /** Sabor médio do que comeu. */
  taste: number;
  resting: boolean;
}

/** Mudança da moral por dia nessas condições. */
export function moralePerDay({ fed, watered, taste, resting }: DayConditions): number {
  const M = MORALE_PER_DAY;
  let change = M.taste * taste * fed + M.noFood * (1 - fed) + M.noWater * (1 - watered);
  if (resting && fed >= 1 && watered >= 1) change += M.rest;
  return change;
}
