import type { Product } from '../items/products';
import { TRANSPORTS } from '../items/transports';
import { itemById } from '../items/items';
import { hash2 } from './noise';
import type { Faction, Settlement, SettlementType } from './worldMap';

/**
 * As lojas e os serviços de cada localidade, como no Caravaneer 2: todas têm Mercado e Armazém, e as
 * outras lojas só existem em algumas. Onde falta a loja de armas ou a de transportes, o Armazém
 * negocia no lugar dela.
 */
export const SHOP_LABELS = {
  mercado: 'Mercado',
  armazem: 'Armazém',
  armas: 'Loja de armas',
  transportes: 'Loja de transportes',
} as const;
export type ShopId = keyof typeof SHOP_LABELS;

/** Ainda sem função: abrem um aviso. */
export const SERVICE_LABELS = {
  clinica: 'Clínica',
  veterinaria: 'Clínica veterinária',
  oficina: 'Oficina mecânica',
  escola: 'Escola',
} as const;
export type ServiceId = keyof typeof SERVICE_LABELS;

export type TownPlaceId = ShopId | ServiceId;
export const PLACE_LABELS: Record<TownPlaceId, string> = { ...SHOP_LABELS, ...SERVICE_LABELS };
export const PLACE_IDS = Object.keys(PLACE_LABELS) as TownPlaceId[];
export const isShop = (id: string): id is ShopId => id in SHOP_LABELS;

/** O que é típico de cada facção, do mais comum para o mais raro. */
const TYPICAL: Record<Faction, TownPlaceId[]> = {
  nomades: ['transportes', 'veterinaria', 'clinica'],
  aguadeiros: ['clinica', 'veterinaria', 'transportes'],
  xerifes: ['armas', 'clinica', 'transportes'],
  sucateiros: ['transportes', 'oficina', 'armas'],
  legiao: ['armas', 'oficina', 'clinica'],
};
/** Quantos lugares típicos cada tipo tem sempre; o seguinte da lista existe em metade deles. */
const HOW_MANY: Record<Exclude<SettlementType, 'cidade' | 'forte-pequeno' | 'forte-medio'>, number> = {
  'vilarejo-pequeno': 0,
  'vilarejo-medio': 1,
  'vilarejo-grande': 2,
};

/** Lojas e serviços da localidade, sempre os mesmos enquanto ela for deste tipo. */
export function townPlaces(place: Pick<Settlement, 'x' | 'y' | 'faction'>, type: SettlementType): TownPlaceId[] {
  const always: TownPlaceId[] = ['mercado', 'armazem'];
  if (type === 'forte-pequeno') return [...always, 'armas'];
  if (type === 'forte-medio') return [...always, 'armas', 'clinica'];
  const typical = TYPICAL[place.faction];
  // Cada cidade tem o que é da facção, a escola e mais um lugar que não é.
  if (type === 'cidade') {
    const others = PLACE_IDS.filter((id) => ![...always, ...typical, 'escola'].includes(id));
    return [...always, ...typical, 'escola', others[Math.floor(hash2(place.x, place.y, 71) * others.length)]];
  }
  const n = HOW_MANY[type] + (hash2(place.x, place.y, 70) < 0.5 ? 1 : 0);
  return [...always, ...typical.slice(0, n)];
}

/** Loja certa de um produto, se a localidade tivesse todas. */
function home(p: Product): ShopId {
  if (p.category === 'transportes') return 'transportes';
  if (p.category === 'equipamentos') return itemById(p.id)?.slot === 'maos' ? 'armas' : 'armazem';
  return p.id === 'medicine' ? 'armazem' : 'mercado';
}

/** Loja em que o produto é negociado aqui. */
export function shopFor(p: Product, places: readonly TownPlaceId[]): ShopId {
  const shop = home(p);
  return places.includes(shop) ? shop : 'armazem';
}

/** O que a loja certa tem sempre à venda: equipamento, armas, animais e carroças. Carros, só nas cidades e com quem os faz. */
export function specialty(p: Product, places: readonly TownPlaceId[]): boolean {
  const own = p.category === 'equipamentos' || (p.category === 'transportes' && TRANSPORTS[p.transport].kind !== 'vehicle');
  return own && places.includes(home(p));
}
