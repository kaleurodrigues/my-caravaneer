import type { LayerSlot } from '../characters/appearance';

/**
 * Itens equipáveis e os campos do corpo onde eles vão. Nenhuma regra aqui depende da tela.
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

export interface Item {
  id: string;
  name: string;
  slot: EquipSlot;
  /** Peso de uma unidade, em kg. */
  weight: number;
  description: string;
  /** Desenho no corpo: camada e opção no manifesto dos personagens. */
  worn: { layer: LayerSlot; option: string };
}

/** Só entram itens com arte do PixelLab (ver tools/10_itens.py). */
const LIST: Item[] = [
  { id: 'camisa-lona', name: 'Camisa de lona', slot: 'tronco', weight: 0.6, description: 'Camisa simples de lona gasta.', worn: { layer: 'camisa', option: 'inicial' } },
  { id: 'armadura-sucata', name: 'Armadura de sucata', slot: 'tronco', weight: 6, description: 'Colete de couro com chapas rebitadas e mangas de lona.', worn: { layer: 'camisa', option: 'armadura-sucata' } },
  { id: 'calca-lona', name: 'Calça de lona', slot: 'pernas', weight: 0.8, description: 'Calça simples de lona gasta.', worn: { layer: 'calca', option: 'inicial' } },
  { id: 'rifle-sucata', name: 'Rifle de sucata', slot: 'maos', weight: 4.2, description: 'Rifle curto de cano e madeira, com luvas de couro.', worn: { layer: 'maos', option: 'rifle-sucata' } },
];

const BY_ID = new Map(LIST.map((i) => [i.id, i]));
export const ITEMS: readonly Item[] = LIST;
export const itemById = (id: string | undefined): Item | undefined => (id === undefined ? undefined : BY_ID.get(id));

/** O que uma pessoa veste: campo -> id do item. */
export type Equipment = Partial<Record<EquipSlot, string>>;
/** Itens soltos na carga: id -> quantidade. */
export type CargoItems = Record<string, number>;

/** Roupa com que todo personagem começa. */
export const START_EQUIPMENT: Equipment = { tronco: 'camisa-lona', pernas: 'calca-lona' };

/** Itens na carga de um jogo novo, até existir o inventário da caravana. */
export const START_ITEMS: CargoItems = { 'armadura-sucata': 1, 'rifle-sucata': 1 };

/** Itens da carga em ordem de campo, já com a quantidade; só os de `slot`, se ele for dado. */
export function cargoList(cargo: CargoItems, slot: EquipSlot | null = null): { item: Item; count: number }[] {
  const order = (i: Item) => EQUIP_SLOTS.findIndex((s) => s.id === i.slot);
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
  if (!item || (cargo[id] ?? 0) <= 0) return false;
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
