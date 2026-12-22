import { campToScreen, scatter, type CampObject, type Rect, type Trodden } from '../camp/layout';
import { hash2 } from '../world/noise';
import type { Faction, Settlement, SettlementType } from '../world/worldMap';

/**
 * O cenário de dentro de uma localidade: a praça com o poço e o mercado no meio, as casas em volta
 * e, nas cidades e nos fortes, a muralha com o portão na frente. Posições em casas isométricas,
 * como no acampamento. O tamanho segue o tipo da localidade e a arquitetura segue a facção.
 */

export type TownPlaceId = 'mercado';

export interface TownPlace {
  id: TownPlaceId;
  label: string;
  objects: CampObject[];
}

export interface TownLayout {
  places: TownPlace[];
  /** Casas, muralha e enfeites: não abrem nada. */
  decor: CampObject[];
  player: { tx: number; ty: number };
  bounds: Rect;
  trodden: Trodden;
}

const FACTIONS: Faction[] = ['nomades', 'aguadeiros', 'xerifes', 'sucateiros', 'legiao'];
const HOUSE_KINDS = 2;
export const TOWN_ART = [
  ...FACTIONS.flatMap((f) => ['casa-0', 'casa-1', 'mercado', 'muro-x', 'muro-y', 'torre'].map((a) => `${f}-${a}`)),
  'poco', 'palmeira-0', 'palmeira-1', 'jarros', 'carroca',
];

/** Quantas casas e a que distância do centro fica a muralha (nenhuma nos vilarejos). */
export const TOWN_SIZE: Record<SettlementType, { houses: number; wall?: number }> = {
  'vilarejo-pequeno': { houses: 3 },
  'vilarejo-medio': { houses: 5 },
  'vilarejo-grande': { houses: 8 },
  cidade: { houses: 16, wall: 13 },
  'forte-pequeno': { houses: 4, wall: 9 },
  'forte-medio': { houses: 7, wall: 9 },
};

/** Distância entre as casas. */
const STEP = 5;
/** Lugares das casas, do centro para fora. A coluna (0, y) da frente fica livre: é a rua do portão. */
const LOTS = [
  [-1, 0], [0, -1], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1],
  [-2, 0], [0, -2], [2, 0], [-2, -1], [1, -2], [-1, -2], [2, -1], [-2, 1], [2, 1], [-1, 2], [1, 2],
];
/** Os trechos de muro medem duas casas de chão. */
const WALL = 2;

function wallAround(faction: Faction, half: number): CampObject[] {
  const out: CampObject[] = [];
  for (let i = -half + 1; i < half; i += WALL) {
    out.push({ art: `${faction}-muro-x`, tx: i, ty: -half }, { art: `${faction}-muro-y`, tx: -half, ty: i }, { art: `${faction}-muro-y`, tx: half, ty: i });
    // O portão: um trecho a menos no meio da frente.
    if (i !== 0) out.push({ art: `${faction}-muro-x`, tx: i, ty: half });
  }
  for (const [tx, ty] of [[-half, -half], [half, -half], [-half, half], [half, half], [-1.4, half], [1.4, half + 0.65]]) {
    out.push({ art: `${faction}-torre`, tx, ty });
  }
  return out;
}

export function townLayout(place: Pick<Settlement, 'x' | 'y' | 'faction'>, type: SettlementType): TownLayout {
  const { faction } = place;
  const { houses, wall } = TOWN_SIZE[type];
  const lots = LOTS.slice(0, houses);
  const at = (i: number, salt: number) => hash2(place.x * 31 + i, place.y * 17 + i, salt);
  const homes = lots.map(([x, y], i) => ({
    art: `${faction}-casa-${Math.floor(at(i, 51) * HOUSE_KINDS)}`,
    // Dentro da muralha as casas ficam alinhadas; no vilarejo, um pouco tortas.
    tx: x * STEP + (wall ? 0 : (at(i, 52) - 0.5) * 1.2),
    ty: y * STEP + (wall ? 0 : (at(i, 53) - 0.5) * 1.2),
  }));
  // Um enfeite no canto da frente de algumas casas.
  const extras = homes.flatMap((h, i): CampObject[] => {
    const arts = ['palmeira-0', 'palmeira-1', 'jarros', 'carroca', 'cargas'];
    return at(i, 54) < 0.65 ? [{ art: arts[Math.floor(at(i, 55) * arts.length)], tx: h.tx + 2.1, ty: h.ty + 1.3 }] : [];
  });

  const reach = wall ?? Math.max(...lots.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y)))) * STEP + 2;
  const gate = campToScreen(0, reach + 5);
  const solid = [...homes, ...extras, ...(wall ? wallAround(faction, wall) : [])];
  const corners = [campToScreen(-reach, -reach), campToScreen(reach, reach), campToScreen(-reach, reach), campToScreen(reach, -reach)];
  const [w, h] = [corners[3].x + 220, corners[1].y + 180];
  const bounds = { x: -w, y: -h, width: 2 * w, height: 2 * h };
  // Os enfeites do deserto ficam fora da localidade.
  const outside = scatter(bounds, [gate]).filter((o) => Math.max(Math.abs(o.tx), Math.abs(o.ty)) > reach + 1.5);

  return {
    places: [{ id: 'mercado', label: 'Mercado', objects: [{ art: `${faction}-mercado`, tx: -1.1, ty: -1.3 }] }],
    decor: [{ art: 'poco', tx: 3, ty: 0.4 }, ...solid, ...outside],
    player: { tx: 0.6, ty: 1.7 },
    bounds,
    trodden: {
      areas: [{ x: 0, y: 10, rx: 210, ry: 110 }],
      paths: [{ from: { x: 0, y: 10 }, to: gate }, ...homes.map((o) => ({ from: { x: 0, y: 10 }, to: campToScreen(o.tx, o.ty + 1.2) }))],
    },
  };
}
