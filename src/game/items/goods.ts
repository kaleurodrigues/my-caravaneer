/**
 * Mercadorias de comércio do Caravaneer 2, com os pesos de lá
 * (https://caravaneer2.fandom.com/wiki/Market_Goods). Os preços são nossos.
 */
interface Good {
  name: string;
  /** Peso de uma unidade, em kg. */
  weight: number;
  /** Preço médio de uma unidade, em dinheiro. */
  price: number;
}

export const GOODS = {
  sal: { name: 'Sal', weight: 1, price: 6 },
  la: { name: 'Lã', weight: 1, price: 8 },
  fio: { name: 'Fio de lã', weight: 1, price: 22 },
  pele: { name: 'Pele', weight: 1.8, price: 10 },
  couro: { name: 'Couro', weight: 1.5, price: 24 },
  sebo: { name: 'Sebo', weight: 1, price: 5 },
  algodao: { name: 'Algodão', weight: 1, price: 5 },
  tecido: { name: 'Tecido', weight: 0.13, price: 4 },
  sabao: { name: 'Sabão', weight: 1, price: 12 },
  vela: { name: 'Vela', weight: 0.02, price: 0.5 },
  papel: { name: 'Papel', weight: 0.08, price: 2 },
  calcario: { name: 'Calcário', weight: 1, price: 1 },
  cal: { name: 'Cal', weight: 1, price: 6 },
  cimento: { name: 'Cimento', weight: 1, price: 4 },
  soda: { name: 'Soda cáustica', weight: 1, price: 15 },
  petroleo: { name: 'Petróleo', weight: 0.9, price: 2 },
  lubrificante: { name: 'Lubrificante', weight: 0.9, price: 10 },
  alcool: { name: 'Álcool', weight: 0.9, price: 10 },
  cannabis: { name: 'Cannabis', weight: 1, price: 12 },
  ouro: { name: 'Ouro', weight: 0.001, price: 60 },
  camisa: { name: 'Camisa', weight: 0.2, price: 12 },
  calca: { name: 'Calça', weight: 0.4, price: 18 },
  sapatos: { name: 'Sapatos', weight: 0.8, price: 20 },
  chapeu: { name: 'Chapéu', weight: 0.2, price: 14 },
  jaqueta: { name: 'Jaqueta', weight: 1.2, price: 40 },
  colete: { name: 'Colete', weight: 0.4, price: 16 },
  turbante: { name: 'Turbante', weight: 0.26, price: 22 },
  'jaqueta-couro': { name: 'Jaqueta de couro', weight: 2, price: 90 },
  'colete-couro': { name: 'Colete de couro', weight: 0.7, price: 55 },
} as const satisfies Record<string, Good>;
export type GoodId = keyof typeof GOODS;
export const GOOD_IDS = Object.keys(GOODS) as GoodId[];

/** Quantas unidades há de cada mercadoria. */
export type GoodStock = Partial<Record<GoodId, number>>;

export const goodsWeight = (stock: GoodStock): number => GOOD_IDS.reduce((sum, id) => sum + (stock[id] ?? 0) * GOODS[id].weight, 0);
