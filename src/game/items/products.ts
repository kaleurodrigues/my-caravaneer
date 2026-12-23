import { SUPPLY_UNIT, SUPPLY_WEIGHT, type StockKey } from './cargo';
import { FOODS, FOOD_IDS, type FoodId } from './foods';
import { GOODS, GOOD_IDS, priced, type GoodId } from './goods';
import { ITEMS } from './items';
import { TRANSPORTS, TRANSPORT_IDS, type TransportId } from './transports';

/** Tudo que um mercado negocia, num formato só. Os preços são o ponto de partida do balanceamento. */
export type ProductCategory = 'alimentos' | 'suprimentos' | 'comercio' | 'equipamentos' | 'transportes';

interface Base {
  id: string;
  name: string;
  /** Peso de uma unidade, em kg. */
  weight: number;
  /** Preço de uma unidade onde o estoque está no normal. */
  price: number;
  /** Quanto o preço reage à fartura e à falta; sem ele, 1. */
  swing?: number;
}
export type Product = Base &
  (
    | { category: 'alimentos'; food: FoodId }
    | { category: 'suprimentos'; stock: StockKey }
    | { category: 'comercio'; good: GoodId }
    | { category: 'equipamentos' }
    | { category: 'transportes'; transport: TransportId }
  );

/**
 * Preços de um décimo dos do Caravaneer 2. Carne humana não tem preço: nenhum mercado aceita. O que
 * nenhum mercado produz tem um preço só.
 */
const FOOD_PRICE: Record<Exclude<FoodId, 'carne-humana'>, { price: number; swing?: number }> = {
  feijao: priced(1.2, 5),
  'carne-bovina': priced(22, 40),
  'carne-camelo': { price: 12 },
  'leite-camela': { price: 2.5 },
  cenoura: priced(0.9, 2.6),
  'queijo-vaca': priced(60, 105),
  'leite-vaca': priced(1, 3.6),
  'carne-burro': { price: 10 },
  'leite-burra': { price: 2.5 },
  'queijo-cabra': priced(100, 180),
  'carne-cabra': priced(14, 30),
  'leite-cabra': priced(1.5, 4.5),
  'carne-cavalo': { price: 12 },
  'leite-egua': { price: 2.5 },
  insetos: priced(0.7, 4),
  'carne-jerboa': priced(4, 8),
  'carne-cordeiro': priced(18, 35),
  'ovo-lagarto': { price: 0.15 },
  'carne-lagarto': priced(3, 7),
  cogumelo: priced(0.9, 2.6),
  ervilha: priced(2.1, 9),
  batata: priced(0.9, 2.4),
  'queijo-ovelha': priced(100, 180),
  'leite-ovelha': priced(2.2, 4.5),
  'ovo-cobra': { price: 0.3 },
  'carne-cobra': priced(3, 7),
  conserva: priced(12, 24),
};
const STOCKS: Partial<Record<StockKey, { name: string; price: number; swing?: number }>> = {
  water: { name: 'Água (1 L)', ...priced(0.15, 0.5) },
  hay: { name: `Feno (fardo de ${SUPPLY_UNIT.hay} kg)`, ...priced(9, 21) },
  medicine: { name: 'Remédio', ...priced(5.5, 9.5) },
  fuel: { name: 'Combustível (1 L)', ...priced(40, 54) },
};

export const PRODUCTS: readonly Product[] = [
  ...(Object.keys(STOCKS) as StockKey[]).map((stock): Product => ({ id: stock, category: 'suprimentos', stock, weight: SUPPLY_WEIGHT[stock], ...STOCKS[stock]! })),
  ...FOOD_IDS.flatMap((food): Product[] =>
    food === 'carne-humana' ? [] : [{ id: food, category: 'alimentos', food, name: FOODS[food].name, weight: FOODS[food].unit, ...FOOD_PRICE[food] }],
  ),
  ...GOOD_IDS.map((good): Product => ({ id: good, category: 'comercio', good, ...GOODS[good] })),
  ...ITEMS.map((i): Product => ({ id: i.id, category: 'equipamentos', name: i.name, weight: i.weight, price: i.price })),
  // Transporte não vai na carga, então não pesa nela.
  ...TRANSPORT_IDS.map((id): Product => ({ id, category: 'transportes', transport: id, name: TRANSPORTS[id].name, weight: 0, price: TRANSPORTS[id].price })),
];
const BY_ID = new Map(PRODUCTS.map((p) => [p.id, p]));
export const productById = (id: string): Product | undefined => BY_ID.get(id);
