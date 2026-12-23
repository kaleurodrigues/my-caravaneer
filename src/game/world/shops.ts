import type { Product } from '../items/products';
import type { TransportId } from '../items/transports';
import type { Faction, SettlementType } from './worldMap';

/**
 * As lojas e os serviços de cada localidade. O tier diz quais existem, igual para todas as facções, e a
 * facção diz o que cada uma vende: as armas dos Nômades são precárias e as da Legião, avançadas. Onde
 * falta uma loja, o Armazém compra o que ela compraria, mas não vende.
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

/** Lojas e serviços por tier. Só Mercado e Armazém existem em todos. */
const TIER_PLACES: Record<SettlementType, TownPlaceId[]> = {
  'vilarejo-pequeno': [],
  'vilarejo-medio': ['transportes'],
  'vilarejo-grande': ['transportes', 'armas', 'clinica'],
  cidade: ['transportes', 'armas', 'clinica', 'veterinaria', 'oficina', 'escola'],
  'forte-pequeno': ['armas'],
  'forte-medio': ['armas', 'clinica', 'oficina'],
};
export const townPlaces = (type: SettlementType): TownPlaceId[] => ['mercado', 'armazem', ...TIER_PLACES[type]];

/** Até que nível de produto e de transporte cada tier vende. */
export const TIER_LEVEL: Record<SettlementType, number> = {
  'vilarejo-pequeno': 1,
  'forte-pequeno': 1,
  'vilarejo-medio': 2,
  'forte-medio': 2,
  'vilarejo-grande': 3,
  cidade: 4,
};
const TRANSPORT_LEVEL: Record<TransportId, number> = {
  burro: 2,
  boi: 2,
  'carroca-pequena': 2,
  cavalo: 3,
  camelo: 3,
  'carroca-media': 3,
  'carroca-grande': 4,
  'carro-leve': 4,
  'carro-grande': 4,
};
/** O que a loja de transportes de cada facção vende. */
export const FACTION_TRANSPORTS: Record<Faction, TransportId[]> = {
  nomades: ['burro', 'boi', 'cavalo', 'camelo', 'carroca-pequena'],
  aguadeiros: ['burro', 'boi', 'camelo', 'carroca-pequena', 'carroca-media'],
  xerifes: ['burro', 'cavalo', 'carroca-pequena', 'carroca-media'],
  sucateiros: ['carroca-pequena', 'carroca-media', 'carroca-grande', 'carro-leve', 'carro-grande'],
  legiao: ['boi', 'carroca-grande', 'carro-leve'],
};

/**
 * O que a loja de armas de cada facção vende, com o nível: 1 em todas as lojas de armas, 2 do forte médio
 * para cima e 3 só na cidade. Por enquanto só a sucata tem arte. O plano para as próximas:
 * - nômades: espadas, bestas, rifles básicos e munição fraca;
 * - aguadeiros: lanças, bestas, pistolas simples e munição fraca;
 * - xerifes: revólveres, espingardas, rifles de repetição e munição comum;
 * - sucateiros: armas e armaduras de sucata e explosivos improvisados;
 * - legião: rifles automáticos, metralhadoras, munição perfurante e armaduras.
 */
const SCRAP = { 'rifle-sucata': 1, 'armadura-sucata': 1 };
export const FACTION_ARMS: Record<Faction, Record<string, number>> = {
  nomades: SCRAP,
  aguadeiros: SCRAP,
  xerifes: SCRAP,
  sucateiros: SCRAP,
  legiao: SCRAP,
};
const ARMS_LEVEL: Partial<Record<SettlementType, number>> = { 'forte-pequeno': 1, 'vilarejo-grande': 1, 'forte-medio': 2, cidade: 3 };
const isArms = (id: string) => Object.values(FACTION_ARMS).some((list) => id in list);

/** Loja certa de um produto, se a localidade tivesse todas. */
function home(p: Product): ShopId {
  if (p.category === 'transportes') return 'transportes';
  if (p.category === 'equipamentos') return isArms(p.id) ? 'armas' : 'armazem';
  return p.id === 'medicine' ? 'armazem' : 'mercado';
}

/** Loja em que o produto é negociado aqui. */
export function shopFor(p: Product, places: readonly TownPlaceId[]): ShopId {
  const shop = home(p);
  return places.includes(shop) ? shop : 'armazem';
}

/**
 * Se a loja da facção vende o produto neste tier, para armas, transportes e roupas. Os outros produtos
 * não dependem da loja (null): quem decide é o mercado.
 */
export function soldInShop(p: Product, faction: Faction, type: SettlementType): boolean | null {
  if (p.category !== 'transportes' && p.category !== 'equipamentos') return null;
  const shop = home(p);
  if (!townPlaces(type).includes(shop)) return false;
  if (p.category === 'transportes') return FACTION_TRANSPORTS[faction].includes(p.transport) && TRANSPORT_LEVEL[p.transport] <= TIER_LEVEL[type];
  return shop !== 'armas' || (FACTION_ARMS[faction][p.id] ?? Infinity) <= (ARMS_LEVEL[type] ?? 0);
}
