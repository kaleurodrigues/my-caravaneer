import { campToScreen, scatter, type CampObject, type Rect, type Trodden } from '../camp/layout';
import { hash2 } from '../world/noise';
import type { Faction, Settlement, SettlementType } from '../world/worldMap';

/**
 * A localidade vista de longe, inteira numa tela, no conceito das cidades do Caravaneer 2: a praça
 * com o mercado e o poço no meio, as casas em volta e, nas cidades, a muralha com o portão na frente.
 * Os fortes são militares: muralha quadrada, torre central e quartéis em fila. Um marcador fica sobre cada serviço. Posições em casas isométricas, como no
 * acampamento. O tamanho segue o tipo da localidade e a arquitetura segue a facção.
 */

/** Serviços com marcador. Por enquanto só o mercado funciona. */
export type TownPlaceId = 'mercado' | 'clinica' | 'escola';

export interface TownPlace {
  id: TownPlaceId;
  label: string;
  object: CampObject;
}

export interface TownLayout {
  places: TownPlace[];
  /** Casas, poço e enfeites: não abrem nada. */
  decor: CampObject[];
  /** Arte da muralha, sem o final que diz a metade (-fundo ou -frente). */
  wall: string | null;
  bounds: Rect;
  trodden: Trodden;
}

const FACTIONS: Faction[] = ['nomades', 'aguadeiros', 'xerifes', 'sucateiros', 'legiao'];
const HOUSE_KINDS = 4;
export const TOWN_ART = [
  ...FACTIONS.flatMap((f) =>
    [
      'casa-0', 'casa-1', 'casa-2', 'casa-3', 'mercado', 'muralha-fundo', 'muralha-frente',
      'forte-pequeno-fundo', 'forte-pequeno-frente', 'forte-medio-fundo', 'forte-medio-frente',
      'torre-pequeno', 'torre-medio', 'quartel-0', 'quartel-1',
    ].map((a) => `${f}-${a}`),
  ),
  'treino', 'poco', 'palmeira-0', 'palmeira-1', 'pedrinha',
];
export const TOWN_PINS: TownPlaceId[] = ['mercado', 'clinica', 'escola'];

/**
 * Quantas casas cada tipo tem e até onde elas vão: `half` para cada lado do centro e `cut` nos
 * cantos, que são cortados para o contorno ficar arredondado.
 */
export const TOWN_SIZE: Record<Exclude<SettlementType, FortType>, { houses: number; half: number; cut: number }> = {
  'vilarejo-pequeno': { houses: 5, half: 2, cut: 3 },
  'vilarejo-medio': { houses: 11, half: 3, cut: 4 },
  'vilarejo-grande': { houses: 20, half: 3, cut: 5 },
  cidade: { houses: 50, half: 4, cut: 6 },
};

type FortType = 'forte-pequeno' | 'forte-medio';
type Spot = [tx: number, ty: number];
interface FortPlan {
  /** Metade do lado da muralha, em casas (os voxels de tools/13_cidades.py divididos por 32). */
  half: number;
  tower: Spot;
  /** Quartéis com a frente para o portão e, depois, virados para o outro lado. */
  barracks: [Spot[], Spot[]];
  market: Spot;
  well: Spot;
  training: Spot;
}

/** Fortes: a posição de cada peça é fixa, em fila, como num acampamento militar. */
export const FORTS: Record<FortType, FortPlan> = {
  'forte-pequeno': {
    half: 86 / 32,
    tower: [-1.1, -1.1],
    barracks: [[[0.8, -1.8]], [[-1.8, 0.8]]],
    market: [1.2, -0.1],
    well: [-0.5, 0.4],
    training: [1.1, 1.2],
  },
  'forte-medio': {
    half: 100 / 32,
    tower: [-1.2, -1.2],
    barracks: [[[0.5, -2.3], [2, -2.3], [1.3, -1.2]], [[-2.3, 0.5], [-2.3, 2], [-1.2, 1.3]]],
    market: [1.5, 0.2],
    well: [0, 0.3],
    training: [1.5, 1.5],
  },
};

/** O menu lateral cobre a direita da tela: a localidade fica no meio do que sobra. */
const MENU_SHIFT = 78;
/** Parte da cena que precisa caber na tela (a menor que o acampamento também usa). */
const VIEW = { width: 600, height: 340 };

/** Lugares das casas em volta da praça, sem a rua que vai dela ao portão. */
function townLots(half: number, cut: number): { x: number; y: number }[] {
  const lots: { x: number; y: number }[] = [];
  for (let y = -half; y <= half; y++) {
    for (let x = -half; x <= half; x++) {
      const square = Math.abs(x) <= 1 && Math.abs(y) <= 1;
      const street = x === 0 && y > 0;
      if (!square && !street && Math.abs(x) + Math.abs(y) <= cut) lots.push({ x, y });
    }
  }
  return lots;
}

/** Pedras e palmeiras do deserto, fora do lugar ocupado, até o fim das telas largas. */
function desert(rx: number, ry: number): CampObject[] {
  return scatter({ x: -900, y: -500, width: 1900, height: 1000 }, [])
    .filter((o) => {
      const p = campToScreen(o.tx, o.ty);
      return Math.abs(p.x) > rx || Math.abs(p.y) > ry;
    })
    .map((o, i) => ({ ...o, art: i % 6 === 0 ? 'palmeira-0' : 'pedrinha' }));
}

const BOUNDS: Rect = { x: MENU_SHIFT - VIEW.width / 2, y: -VIEW.height / 2, width: VIEW.width, height: VIEW.height };

function fortLayout(faction: Faction, type: FortType): TownLayout {
  const { half, tower, barracks, market, well, training } = FORTS[type];
  const put = (art: string, [tx, ty]: Spot): CampObject => ({ art, tx, ty });
  return {
    places: [{ id: 'mercado', label: 'Mercado', object: put(`${faction}-mercado`, market) }],
    decor: [
      put(type === 'forte-medio' ? `${faction}-torre-medio` : `${faction}-torre-pequeno`, tower),
      ...barracks.flatMap((row, i) => row.map((spot) => put(`${faction}-quartel-${i}`, spot))),
      put('poco', well),
      put('treino', training),
      ...desert(half * 64 + 90, half * 32 + 70),
    ],
    wall: `${faction}-${type}`,
    bounds: BOUNDS,
    trodden: {
      areas: [{ x: 0, y: 0, rx: half * 64 + 30, ry: half * 32 + 20 }],
      paths: [{ from: { x: 0, y: 0 }, to: campToScreen(0, half + 6) }],
    },
  };
}

export function townLayout(place: Pick<Settlement, 'x' | 'y' | 'faction'>, type: SettlementType): TownLayout {
  const { faction } = place;
  if (type === 'forte-pequeno' || type === 'forte-medio') return fortLayout(faction, type);
  const { houses, half, cut } = TOWN_SIZE[type];
  const at = (x: number, y: number, salt: number) => hash2(place.x * 31 + x, place.y * 17 + y, salt);
  // As casas enchem primeiro os lugares perto da praça, com um pouco de sorteio.
  const near = (l: { x: number; y: number }) => Math.hypot(l.x, l.y) + at(l.x, l.y, 50) * 1.6;
  const lots = townLots(half, cut).sort((a, b) => near(a) - near(b));
  const homes = lots.slice(0, houses).map(({ x, y }) => ({
    art: `${faction}-casa-${Math.floor(at(x, y, 51) * HOUSE_KINDS)}`,
    tx: x + (at(x, y, 52) - 0.5) * 0.14,
    ty: y + (at(x, y, 53) - 0.5) * 0.14,
  }));
  const palms = lots.slice(houses).filter(({ x, y }) => at(x, y, 54) < 0.5);

  const places: TownPlace[] = [{ id: 'mercado', label: 'Mercado', object: { art: `${faction}-mercado`, tx: -0.35, ty: -0.45 } }];
  // A clínica e a escola só existem nas cidades e ocupam duas das casas.
  if (type === 'cidade') {
    const take = (x: number, y: number) => homes.splice(homes.findIndex((h) => Math.round(h.tx) === x && Math.round(h.ty) === y), 1)[0];
    places.push(
      { id: 'clinica', label: 'Clínica', object: { ...take(-3, 1), art: `${faction}-casa-1` } },
      { id: 'escola', label: 'Escola', object: { ...take(3, -1), art: `${faction}-casa-0` } },
    );
  }

  return {
    places,
    decor: [
      { art: 'poco', tx: -0.3, ty: 1.35 },
      ...homes,
      ...palms.map(({ x, y }) => ({ art: `palmeira-${at(x, y, 55) < 0.5 ? 0 : 1}`, tx: x, ty: y })),
      ...desert(cut * 32 + 90, half * 32 + 70),
    ],
    wall: type === 'cidade' ? `${faction}-muralha` : null,
    bounds: BOUNDS,
    trodden: {
      areas: [{ x: 0, y: 0, rx: cut * 32 + 50, ry: half * 32 + 20 }],
      paths: [{ from: { x: 0, y: 0 }, to: campToScreen(0, half + 6) }],
    },
  };
}
