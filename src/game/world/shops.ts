import { itemById, type ItemKind } from '../items/items';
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
  cabra: 2,
  ovelha: 2,
  boi: 2,
  'carroca-pequena': 2,
  cavalo: 3,
  camelo: 3,
  'carroca-media': 3,
  'carroca-grande': 4,
  'carro-leve': 4,
  'carro-grande': 4,
  'carroca-fibra': 4,
  'vagao-metal': 4,
  caminhao: 4,
};
/** O que a loja de transportes de cada facção vende. */
export const FACTION_TRANSPORTS: Record<Faction, TransportId[]> = {
  nomades: ['burro', 'boi', 'cavalo', 'camelo', 'ovelha', 'cabra', 'carroca-pequena'],
  aguadeiros: ['burro', 'boi', 'camelo', 'cabra', 'carroca-pequena', 'carroca-media'],
  xerifes: ['burro', 'cavalo', 'ovelha', 'carroca-pequena', 'carroca-media'],
  sucateiros: ['carroca-pequena', 'carroca-media', 'carroca-grande', 'carroca-fibra', 'vagao-metal', 'carro-leve', 'carro-grande', 'caminhao'],
  legiao: ['boi', 'carroca-grande', 'vagao-metal', 'carro-leve', 'caminhao'],
};

/** Itens que são da loja de armas; os outros equipamentos ficam no Armazém. */
const ARMS_KINDS: ItemKind[] = ['armadura', 'arma-branca', 'arma-distancia', 'explosivo', 'municao', 'acessorio'];
const isArms = (id: string) => ARMS_KINDS.includes(itemById(id)!.kind);

/** Lista de uma loja de armas por nível: 1 em todas as lojas de armas, 2 do forte médio para cima e 3 só na cidade. */
const levels = (...lists: string[][]): Record<string, number> => Object.fromEntries(lists.flatMap((ids, i) => ids.map((id) => [id, i + 1])));
const SCRAP = ['rifle-sucata', 'armadura-sucata'];
/**
 * O que a loja de armas de cada facção vende. Primeira distribuição, para o planejamento da economia:
 * - nômades: armas precárias, como facas, espadas, bestas e rifles de ferrolho, com munição comum;
 * - aguadeiros: ferramentas de roça, bestas e pistolas simples;
 * - xerifes: revólveres, espingardas e rifles de repetição;
 * - sucateiros: sucata, porretes pesados e explosivos improvisados;
 * - legião: fuzis, metralhadoras, munição perfurante, armaduras e miras.
 */
export const FACTION_ARMS: Record<Faction, Record<string, number>> = {
  nomades: levels(
    [...SCRAP, 'cano', 'taco', 'faca-pequena', 'faca-grande', 'cutelo', 'facao', 'machadinha', 'maca-osso', 'besta-de-mao', 'virote'],
    ['besta', 'cimitarra', 'dao', 'porrete-grande', 'maca-espinhos', 'mosin-nagant', '7.62x54r-fmj'],
    ['espada-longa', 'katana', 'smle', '303-fmj', 'capacete-panela'],
  ),
  aguadeiros: levels(
    [...SCRAP, 'cano', 'pe-de-cabra', 'faca-pequena', 'faca-grande', 'facao', 'soco-ingles', 'besta-de-mao', 'virote'],
    ['besta', 'machadinha', 'luger-p08', '9mm-lrn', 'coquetel-molotov'],
    ['glock-17', '9mm-fmj', 'izh-18', '12-4-buck', 'capacete-moto'],
  ),
  xerifes: levels(
    [...SCRAP, 'faca-grande', 'taco', 'luger-p08', '9mm-lrn', '9mm-fmj', 'cano-serrado', '12-4-buck', '12-1-buck'],
    ['colt-python', '357-jhp', '357-wfngc', 'izh-18', 'winchester-21', '12-00-buck', '12-balote', 'smle', '303-fmj', 'capacete-moto'],
    ['glock-17', '9mm-jhp', 'remington-870', '12-0000-buck', 'm1-garand', '30-06-btsp', '303-hpbt', 'luneta-pistola', 'luneta-2x20'],
  ),
  sucateiros: levels(
    [...SCRAP, 'cano', 'pe-de-cabra', 'martelo', 'marreta', 'capacete-panela', 'coquetel-molotov'],
    ['maca-medieval', 'maca-espinhos', 'machado-bombeiro', 'placa-ferro', 'capacete-moto', 'cano-serrado', '12-4-buck', '12-1-buck'],
    ['lanca-chamas', 'combustivel-lanca-chamas', 'uzi', '9mm-fmj', 'm1-bazooka', 'm6-he'],
  ),
  legiao: levels(
    [...SCRAP, 'faca-grande', 'mosin-nagant', '7.62x54r-fmj', 'glock-17', '9mm-fmj', 'capacete-militar'],
    ['akm', '7.62x39-fmj', '7.62x39-m43', 'uzi', '9mm-jhp', 'm1-garand', '30-06-btsp', '30-06-ap', '7.62x54r-ap', '7.62x54r-hpbt', 'armadura-militar', 'm67'],
    [
      ...['m16', '5.56-fmjbt', '5.56-hpbt', 'fn-p90', '5.7-ap', '5.7-jhp', 'mg-42', '7.92-rws', 'm21', 'm-134', '7.62x51-fmj', '7.62x51-bthp', 'm32-mgl', '40mm-m381', '40mm-m576'],
      ...['7.62x39-uranio', '7.62x51-uranio', '7.92-uranio', '7.62x54r-uranio', '30-06-uranio', 'capacete-elite', 'mira-laser', 'luneta-8x32', 'luneta-24x50', 'mira-digital'],
    ],
  ),
};
const ARMS_LEVEL: Partial<Record<SettlementType, number>> = { 'forte-pequeno': 1, 'vilarejo-grande': 1, 'forte-medio': 2, cidade: 3 };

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
 * Se a loja da facção vende o produto neste tier, para transportes e equipamentos: as armas pela lista
 * da facção, e o resto, no Armazém, pelo tier. Os outros produtos não dependem da loja (null): quem
 * decide é o mercado.
 */
export function soldInShop(p: Product, faction: Faction, type: SettlementType): boolean | null {
  if (p.category !== 'transportes' && p.category !== 'equipamentos') return null;
  const shop = home(p);
  if (!townPlaces(type).includes(shop)) return false;
  if (p.category === 'transportes') return FACTION_TRANSPORTS[faction].includes(p.transport) && TRANSPORT_LEVEL[p.transport] <= TIER_LEVEL[type];
  if (shop === 'armas') return (FACTION_ARMS[faction][p.id] ?? Infinity) <= (ARMS_LEVEL[type] ?? 0);
  const item = itemById(p.id)!;
  return !item.rare && (item.level ?? 1) <= TIER_LEVEL[type];
}
