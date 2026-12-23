import { SUPPLY_UNIT, SUPPLY_WEIGHT, type StockKey } from './cargo';
import { FOODS, FOOD_IDS, type FoodId } from './foods';
import { GOODS, GOOD_IDS, type GoodId } from './goods';
import { ITEMS } from './items';
import { TRANSPORTS, TRANSPORT_IDS, type TransportId } from './transports';

/** Tudo que um mercado negocia, num formato só. Os preços são o ponto de partida do balanceamento. */
export type ProductCategory = 'alimentos' | 'suprimentos' | 'comercio' | 'equipamentos' | 'transportes';

interface Base {
  id: string;
  name: string;
  /** Peso de uma unidade, em kg. */
  weight: number;
  /** Preço médio de uma unidade, em moedas. */
  price: number;
}
export type Product = Base &
  (
    | { category: 'alimentos'; food: FoodId }
    | { category: 'suprimentos'; stock: StockKey }
    | { category: 'comercio'; good: GoodId }
    | { category: 'equipamentos' }
    | { category: 'transportes'; transport: TransportId }
  );

/** Carne humana não tem preço: nenhum mercado aceita. */
const FOOD_PRICE: Record<Exclude<FoodId, 'carne-humana'>, number> = {
  feijao: 2,
  'carne-bovina': 9,
  'carne-camelo': 5,
  'leite-camela': 2,
  cenoura: 2,
  'queijo-vaca': 18,
  'leite-vaca': 2,
  'carne-burro': 5,
  'leite-burra': 2,
  'queijo-cabra': 18,
  'carne-cabra': 8,
  'leite-cabra': 2,
  'carne-cavalo': 6,
  'leite-egua': 2,
  insetos: 3,
  'carne-jerboa': 6,
  'carne-cordeiro': 9,
  'ovo-lagarto': 0.15,
  'carne-lagarto': 5,
  cogumelo: 2,
  ervilha: 3,
  batata: 2.5,
  'queijo-ovelha': 20,
  'leite-ovelha': 2.5,
  'ovo-cobra': 0.3,
  'carne-cobra': 5,
};
const STOCKS: Partial<Record<StockKey, { name: string; price: number }>> = {
  water: { name: 'Água (1 L)', price: 0.5 },
  hay: { name: `Feno (fardo de ${SUPPLY_UNIT.hay} kg)`, price: 4 },
  medicine: { name: 'Remédio', price: 3 },
  fuel: { name: 'Combustível (1 L)', price: 4 },
};
const ITEM_PRICE: Record<string, number> = { 'camisa-lona': 15, 'calca-lona': 20, 'armadura-sucata': 180, 'rifle-sucata': 250 };

export const PRODUCTS: readonly Product[] = [
  ...(Object.keys(STOCKS) as StockKey[]).map((stock): Product => ({ id: stock, category: 'suprimentos', stock, weight: SUPPLY_WEIGHT[stock], ...STOCKS[stock]! })),
  ...FOOD_IDS.flatMap((food): Product[] =>
    food === 'carne-humana' ? [] : [{ id: food, category: 'alimentos', food, name: FOODS[food].name, weight: FOODS[food].unit, price: FOOD_PRICE[food] }],
  ),
  ...GOOD_IDS.map((good): Product => ({ id: good, category: 'comercio', good, ...GOODS[good] })),
  ...ITEMS.map((i): Product => ({ id: i.id, category: 'equipamentos', name: i.name, weight: i.weight, price: ITEM_PRICE[i.id] })),
  // Transporte não vai na carga, então não pesa nela.
  ...TRANSPORT_IDS.map((id): Product => ({ id, category: 'transportes', transport: id, name: TRANSPORTS[id].name, weight: 0, price: TRANSPORTS[id].price })),
];
const BY_ID = new Map(PRODUCTS.map((p) => [p.id, p]));
export const productById = (id: string): Product | undefined => BY_ID.get(id);
