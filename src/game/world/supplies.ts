/** Suprimentos que a caravana carrega: comida em kg e água em litros. */
export interface Supplies {
  food: number;
  water: number;
}

/** Consumo por dia de cada pessoa e de cada camelo (no deserto, a forragem vai na carga). */
export const PERSON_PER_DAY: Supplies = { food: 1, water: 4 };
export const CAMEL_PER_DAY: Supplies = { food: 4, water: 8 };

/** Com o que um jogo novo começa. */
export const START_SUPPLIES: Supplies = { food: 120, water: 300 };
export const START_CAMELS = 3;

/** Quanto a caravana gasta em `hours` horas, viajando ou parada. */
export function consumption(hours: number, crew: number, camels: number): Supplies {
  const days = hours / 24;
  return {
    food: (crew * PERSON_PER_DAY.food + camels * CAMEL_PER_DAY.food) * days,
    water: (crew * PERSON_PER_DAY.water + camels * CAMEL_PER_DAY.water) * days,
  };
}
