import type { LayerSlot } from '../characters/appearance';
import { CATALOG, type Caliber } from './catalog';

/**
 * Itens da carga e os campos do corpo onde os equipáveis vão. Nenhuma regra aqui depende da tela.
 */

/** Campos equipáveis, na ordem em que aparecem de cada lado do boneco. */
export const EQUIP_SLOTS = [
  { id: 'cabeca', label: 'Cabeça', side: 'left' },
  { id: 'tronco', label: 'Tronco', side: 'left' },
  { id: 'cintura', label: 'Cintura', side: 'left' },
  { id: 'pernas', label: 'Pernas', side: 'left' },
  { id: 'pes', label: 'Pés', side: 'left' },
  { id: 'ombros', label: 'Ombros', side: 'right' },
  { id: 'costas', label: 'Costas', side: 'right' },
  { id: 'bracos', label: 'Braços', side: 'right' },
  { id: 'maos', label: 'Mãos', side: 'right' },
] as const;

export type EquipSlot = (typeof EQUIP_SLOTS)[number]['id'];

/** Tipos de item, na ordem em que aparecem na carga. */
export const ITEM_KINDS = {
  roupa: 'Roupa',
  armadura: 'Armadura',
  'arma-branca': 'Arma branca',
  'arma-distancia': 'Arma de longe',
  explosivo: 'Explosivo',
  municao: 'Munição',
  acessorio: 'Acessório de arma',
  'primeiros-socorros': 'Primeiros socorros',
  ferramenta: 'Ferramenta',
  recipiente: 'Recipiente',
  aparelho: 'Aparelho',
  diverso: 'Diverso',
} as const;
export type ItemKind = keyof typeof ITEM_KINDS;

export interface Item {
  id: string;
  name: string;
  kind: ItemKind;
  /** Peso de uma unidade, em kg. */
  weight: number;
  /** Preço médio de uma unidade, em dinheiro. */
  price: number;
  description: string;
  /** Campo do corpo em que vai, se for de vestir ou empunhar. */
  slot?: EquipSlot;
  /** Desenho no corpo: camada e opção no manifesto dos personagens. Sem ele, o item ainda não pode ser equipado. */
  worn?: { layer: LayerSlot; option: string };
  /** Números do item, pelo nome com que aparecem na tela. */
  stats?: Readonly<Record<string, number | string>>;
  /** Arma: o calibre que ela usa. Munição: o calibre dela. */
  ammo?: Caliber;
  caliber?: Caliber;
  /** A partir de que tier o Armazém vende (1 a 4); as armas seguem a lista de cada facção. */
  level?: number;
  /** Não está à venda em loja nenhuma. */
  rare?: boolean;
}

/** Os itens que já têm arte do PixelLab (ver tools/10_itens.py); os outros estão em catalog.ts. */
const ART: Item[] = [
  { id: 'camisa-lona', name: 'Camisa de lona', kind: 'roupa', slot: 'tronco', weight: 0.6, price: 15, description: 'Camisa simples de lona gasta.', worn: { layer: 'camisa', option: 'inicial' } },
  { id: 'armadura-sucata', name: 'Armadura de sucata', kind: 'armadura', slot: 'tronco', weight: 6, price: 180, description: 'Colete de couro com chapas rebitadas e mangas de lona.', worn: { layer: 'camisa', option: 'armadura-sucata' } },
  { id: 'calca-lona', name: 'Calça de lona', kind: 'roupa', slot: 'pernas', weight: 0.8, price: 20, description: 'Calça simples de lona gasta.', worn: { layer: 'calca', option: 'inicial' } },
  { id: 'rifle-sucata', name: 'Rifle de sucata', kind: 'arma-distancia', slot: 'maos', weight: 4.2, price: 250, description: 'Rifle curto de cano e madeira, com luvas de couro.', worn: { layer: 'maos', option: 'rifle-sucata' } },
];
const LIST: Item[] = [...ART, ...CATALOG];

const BY_ID = new Map(LIST.map((i) => [i.id, i]));
export const ITEMS: readonly Item[] = LIST;
export const itemById = (id: string | undefined): Item | undefined => (id === undefined ? undefined : BY_ID.get(id));
/** Pode ser vestido ou empunhado: tem campo no corpo e desenho para o boneco. */
export const wearable = (item: Item): item is Item & { slot: EquipSlot; worn: NonNullable<Item['worn']> } => item.slot !== undefined && item.worn !== undefined;

/** O que uma pessoa veste: campo -> id do item. */
export type Equipment = Partial<Record<EquipSlot, string>>;
/** Itens soltos na carga: id -> quantidade. */
export type CargoItems = Record<string, number>;

/** Roupa com que todo personagem começa. */
export const START_EQUIPMENT: Equipment = { tronco: 'camisa-lona', pernas: 'calca-lona' };

/** Itens na carga de um jogo novo: nenhum, só a roupa do corpo. */
export const START_ITEMS: CargoItems = {};

/** Itens da carga, os de vestir primeiro e em ordem de campo, já com a quantidade; só os de `slot`, se ele for dado. */
export function cargoList(cargo: CargoItems, slot: EquipSlot | null = null): { item: Item; count: number }[] {
  const kinds = Object.keys(ITEM_KINDS);
  const order = (i: Item) => (wearable(i) ? EQUIP_SLOTS.findIndex((s) => s.id === i.slot) : 100 + kinds.indexOf(i.kind));
  return LIST.filter((i) => (cargo[i.id] ?? 0) > 0 && (!slot || i.slot === slot))
    .sort((a, b) => order(a) - order(b))
    .map((item) => ({ item, count: cargo[item.id] }));
}

function addToCargo(cargo: CargoItems, id: string, n: number): void {
  const left = (cargo[id] ?? 0) + n;
  if (left > 0) cargo[id] = left;
  else delete cargo[id];
}

/** Tira um item da carga e veste; o que estava no campo volta para a carga. Devolve se deu certo. */
export function equipItem(cargo: CargoItems, worn: Equipment, id: string): boolean {
  const item = itemById(id);
  if (!item || !wearable(item) || (cargo[id] ?? 0) <= 0) return false;
  addToCargo(cargo, id, -1);
  unequipSlot(cargo, worn, item.slot);
  worn[item.slot] = id;
  return true;
}

/** Tira o item de um campo e guarda na carga. Devolve se havia algo nele. */
export function unequipSlot(cargo: CargoItems, worn: Equipment, slot: EquipSlot): boolean {
  const id = worn[slot];
  if (id === undefined) return false;
  delete worn[slot];
  addToCargo(cargo, id, 1);
  return true;
}

/** Peso de tudo que a pessoa veste, em kg. */
export function equipmentWeight(worn: Equipment): number {
  return Object.values(worn).reduce((sum, id) => sum + (itemById(id)?.weight ?? 0), 0);
}

/** Opção de cada camada do corpo que a roupa preenche. */
export function wornLayers(worn: Equipment): Partial<Record<LayerSlot, string>> {
  const out: Partial<Record<LayerSlot, string>> = {};
  for (const id of Object.values(worn)) {
    const w = itemById(id)?.worn;
    if (w) out[w.layer] = w.option;
  }
  return out;
}
