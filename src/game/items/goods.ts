/**
 * Mercadorias de comércio do Caravaneer 2, com os pesos de lá
 * (https://caravaneer2.fandom.com/wiki/Market_Goods). Os preços são um décimo dos de lá
 * (https://caravaneer2.fandom.com/wiki/Trade_Routes), como os das armas.
 */
interface Good {
  name: string;
  /** Peso de uma unidade, em kg. */
  weight: number;
  /** Preço de uma unidade onde o estoque está no normal. */
  price: number;
  /** Quanto o preço reage à fartura e à falta; sem ele, 1. */
  swing?: number;
}

/**
 * Preço de um produto a partir do que o jogador paga onde ele é produzido (`low`) e do que recebe onde
 * ele faz falta (`high`). Cada produto tem a sua distância entre os dois: a matéria-prima vale várias
 * vezes mais longe de casa, o fabricado vale muito e muda pouco.
 */
export function priced(low: number, high: number): { price: number; swing: number } {
  // No mercado, quem produz tem 1,4 do estoque normal (preço 0,6) e quem precisa tem 0,4 (preço 1,6);
  // o mercador fica com 20% em cada ponta.
  const swing = Math.log(high / 0.8 / (low / 1.2)) / Math.log(1.6 / 0.6);
  return { price: Math.round((low / 1.2 / 0.6 ** swing) * 100) / 100, swing };
}

export const GOODS = {
  sal: { name: 'Sal', weight: 1, ...priced(20, 38) },
  la: { name: 'Lã', weight: 1, ...priced(0.8, 7) },
  fio: { name: 'Fio de lã', weight: 1, ...priced(25, 60) },
  pele: { name: 'Pele', weight: 1.8, ...priced(7, 17) },
  couro: { name: 'Couro', weight: 1.5, ...priced(55, 110) },
  sebo: { name: 'Sebo', weight: 1, ...priced(8.5, 15) },
  algodao: { name: 'Algodão', weight: 1, ...priced(2.3, 10) },
  tecido: { name: 'Tecido', weight: 0.13, ...priced(22, 34) },
  sabao: { name: 'Sabão', weight: 1, ...priced(160, 222) },
  vela: { name: 'Vela', weight: 0.02, ...priced(2.8, 3.7) },
  papel: { name: 'Papel', weight: 0.08, ...priced(51, 69) },
  calcario: { name: 'Calcário', weight: 1, ...priced(1.6, 5.2) },
  cal: { name: 'Cal', weight: 1, ...priced(140, 179) },
  cimento: { name: 'Cimento', weight: 1, ...priced(250, 356) },
  soda: { name: 'Soda cáustica', weight: 1, ...priced(170, 228) },
  petroleo: { name: 'Petróleo', weight: 0.9, ...priced(2.1, 7) },
  lubrificante: { name: 'Lubrificante', weight: 0.9, ...priced(90, 135) },
  alcool: { name: 'Álcool', weight: 0.9, ...priced(6.5, 15) },
  cannabis: { name: 'Cannabis', weight: 1, ...priced(5.3, 12) },
  ouro: { name: 'Ouro', weight: 0.001, price: 55 },
  camisa: { name: 'Camisa', weight: 0.2, ...priced(155, 215) },
  calca: { name: 'Calça', weight: 0.4, ...priced(250, 350) },
  sapatos: { name: 'Sapatos', weight: 0.8, ...priced(80, 118) },
  chapeu: { name: 'Chapéu', weight: 0.2, ...priced(90, 130) },
  jaqueta: { name: 'Jaqueta', weight: 1.2, ...priced(210, 370) },
  colete: { name: 'Colete', weight: 0.4, ...priced(90, 130) },
  turbante: { name: 'Turbante', weight: 0.26, ...priced(120, 170) },
  'jaqueta-couro': { name: 'Jaqueta de couro', weight: 2, ...priced(650, 900) },
  'colete-couro': { name: 'Colete de couro', weight: 0.7, ...priced(450, 650) },
} as const satisfies Record<string, Good>;
export type GoodId = keyof typeof GOODS;
export const GOOD_IDS = Object.keys(GOODS) as GoodId[];

/** Quantas unidades há de cada mercadoria. */
export type GoodStock = Partial<Record<GoodId, number>>;

export const goodsWeight = (stock: GoodStock): number => GOOD_IDS.reduce((sum, id) => sum + (stock[id] ?? 0) * GOODS[id].weight, 0);
