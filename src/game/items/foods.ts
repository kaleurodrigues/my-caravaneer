/**
 * Os alimentos do Caravaneer 2, com os valores de lá (https://caravaneer2.fandom.com/wiki/Food).
 * A umidade diminui a água que a pessoa precisa beber, e o sabor mexe na moral.
 */
interface Food {
  name: string;
  /** Calorias por kg. */
  kcal: number;
  /** Parte do peso que é água, de 0 a 1. */
  moisture: number;
  /** Efeito na moral. */
  taste: number;
  /** Peso de uma unidade, em kg. */
  unit: number;
}

export const FOODS = {
  'feijao': { name: 'Feijão', kcal: 310, moisture: 0.3, taste: 1, unit: 1 },
  'carne-bovina': { name: 'Carne bovina', kcal: 1740, moisture: 0.4, taste: 7, unit: 1 },
  'carne-camelo': { name: 'Carne de camelo', kcal: 980, moisture: 0.45, taste: 1, unit: 1 },
  'leite-camela': { name: 'Leite de camela', kcal: 600, moisture: 0.9, taste: 0, unit: 1 },
  'cenoura': { name: 'Cenoura', kcal: 520, moisture: 0.7, taste: 0, unit: 1 },
  'queijo-vaca': { name: 'Queijo de vaca', kcal: 3560, moisture: 0.2, taste: 9, unit: 1 },
  'leite-vaca': { name: 'Leite de vaca', kcal: 660, moisture: 0.89, taste: 2, unit: 1 },
  'carne-burro': { name: 'Carne de burro', kcal: 1950, moisture: 0.4, taste: 0, unit: 1 },
  'leite-burra': { name: 'Leite de burra', kcal: 440, moisture: 0.89, taste: 0, unit: 1 },
  'queijo-cabra': { name: 'Queijo de cabra', kcal: 3640, moisture: 0.45, taste: 9, unit: 1 },
  'carne-cabra': { name: 'Carne de cabra', kcal: 1950, moisture: 0.4, taste: 5, unit: 1 },
  'leite-cabra': { name: 'Leite de cabra', kcal: 600, moisture: 0.89, taste: 3, unit: 1 },
  'carne-cavalo': { name: 'Carne de cavalo', kcal: 1330, moisture: 0.4, taste: 2, unit: 1 },
  'leite-egua': { name: 'Leite de égua', kcal: 440, moisture: 0.9, taste: 1, unit: 1 },
  'carne-humana': { name: 'Carne humana', kcal: 1800, moisture: 0.4, taste: 5, unit: 1 },
  'insetos': { name: 'Insetos', kcal: 1210, moisture: 0.4, taste: -3, unit: 1 },
  'carne-jerboa': { name: 'Carne de jerboa', kcal: 1650, moisture: 0.4, taste: -1, unit: 1 },
  'carne-cordeiro': { name: 'Carne de cordeiro', kcal: 1830, moisture: 0.4, taste: 6, unit: 1 },
  'ovo-lagarto': { name: 'Ovo de lagarto', kcal: 140, moisture: 0.4, taste: 5, unit: 0.01 },
  'carne-lagarto': { name: 'Carne de lagarto', kcal: 950, moisture: 0.4, taste: 2, unit: 1 },
  'cogumelo': { name: 'Cogumelo', kcal: 220, moisture: 0.5, taste: 4, unit: 1 },
  'ervilha': { name: 'Ervilha', kcal: 810, moisture: 0.8, taste: 2, unit: 1 },
  'batata': { name: 'Batata', kcal: 770, moisture: 0.4, taste: 0, unit: 1 },
  'queijo-ovelha': { name: 'Queijo de ovelha', kcal: 3200, moisture: 0.35, taste: 10, unit: 1 },
  'leite-ovelha': { name: 'Leite de ovelha', kcal: 950, moisture: 0.89, taste: 1, unit: 1 },
  'ovo-cobra': { name: 'Ovo de cobra', kcal: 141, moisture: 0.3, taste: 6, unit: 0.022 },
  'carne-cobra': { name: 'Carne de cobra', kcal: 930, moisture: 0.4, taste: 2, unit: 1 },
  // Nosso: legumes dos Aguadeiros conservados com o sal da Legião.
  'conserva': { name: 'Conserva de legumes', kcal: 450, moisture: 0.6, taste: 4, unit: 1 },
} as const satisfies Record<string, Food>;
export type FoodId = keyof typeof FOODS;
export const FOOD_IDS = Object.keys(FOODS) as FoodId[];

/** Informações nutricionais de um alimento, como aparecem na carga e na loja. */
export function foodFacts(id: FoodId): [label: string, value: string][] {
  const { kcal, moisture, taste } = FOODS[id];
  return [
    ['Calorias em 100 g', (kcal / 10).toLocaleString('pt-BR')],
    ['Porcentagem de água', `${Math.round(moisture * 100)}%`],
    ['Sabor', taste > 0 ? `+${taste}` : `${taste}`],
  ];
}

/** Quanto há de cada alimento, em kg. */
export type FoodStock = Partial<Record<FoodId, number>>;

/** Com o que um jogo novo começa: dá para uns quatro dias e meio de uma pessoa. */
export const START_FOODS: FoodStock = { 'queijo-cabra': 2, 'carne-cabra': 1 };

/** O que a caça traz, em partes iguais. */
export const HUNTED: FoodId[] = ['carne-jerboa', 'carne-lagarto', 'carne-cobra'];
/** Calorias de 1 kg de caça. */
export const HUNTED_KCAL = HUNTED.reduce((sum, id) => sum + FOODS[id].kcal, 0) / HUNTED.length;

export const foodKcal = (stock: FoodStock): number => FOOD_IDS.reduce((sum, id) => sum + (stock[id] ?? 0) * FOODS[id].kcal, 0);
export const foodWeight = (stock: FoodStock): number => FOOD_IDS.reduce((sum, id) => sum + (stock[id] ?? 0), 0);

/** Média de `value` nos alimentos da carga, contando pelas calorias de cada um. */
const average = (stock: FoodStock, value: (id: FoodId) => number): number => {
  const total = foodKcal(stock);
  return total > 0 ? FOOD_IDS.reduce((sum, id) => sum + (stock[id] ?? 0) * FOODS[id].kcal * value(id), 0) / total : 0;
};
/** Sabor médio do que se come. */
export const averageTaste = (stock: FoodStock): number => average(stock, (id) => FOODS[id].taste);
/** Água que vem na comida, em litros por caloria. */
export const waterPerKcal = (stock: FoodStock): number => average(stock, (id) => FOODS[id].moisture / FOODS[id].kcal);

/** Come `kcal` calorias, tirando a mesma parte de cada alimento. */
export function eat(stock: FoodStock, kcal: number): void {
  const total = foodKcal(stock);
  const left = total > kcal ? 1 - kcal / total : 0;
  for (const id of FOOD_IDS) {
    if (left === 0) delete stock[id];
    else if (stock[id]) stock[id] *= left;
  }
}
