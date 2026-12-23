import { campToScreen, scatter, type CampObject, type Rect, type Trodden } from '../camp/layout';
import { hash2 } from '../world/noise';
import type { Faction, Settlement, SettlementType } from '../world/worldMap';

/**
 * A localidade vista de longe, inteira numa tela, no conceito das cidades do Caravaneer 2: a praça
 * com o mercado e o poço no meio, as casas em volta e, nas cidades e nos fortes, a muralha com o
 * portão na frente. Um marcador fica sobre cada serviço. Posições em casas isométricas, como no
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
      'casa-0', 'casa-1', 'casa-2', 'casa-3', 'mercado',
      'muralha-grande-fundo', 'muralha-grande-frente', 'muralha-pequena-fundo', 'muralha-pequena-frente',
    ].map((a) => `${f}-${a}`),
  ),
  'poco', 'palmeira-0', 'palmeira-1', 'pedrinha',
];
export const TOWN_PINS: TownPlaceId[] = ['mercado', 'clinica', 'escola'];

/**
 * Quantas casas cada tipo tem e até onde elas vão: `half` para cada lado do centro e `cut` nos
 * cantos, que são cortados para o contorno ficar arredondado.
 */
export const TOWN_SIZE: Record<SettlementType, { houses: number; half: number; cut: number; wall?: 'grande' | 'pequena' }> = {
  'vilarejo-pequeno': { houses: 5, half: 2, cut: 3 },
  'vilarejo-medio': { houses: 11, half: 3, cut: 4 },
  'vilarejo-grande': { houses: 20, half: 3, cut: 5 },
  cidade: { houses: 50, half: 4, cut: 6, wall: 'grande' },
  'forte-pequeno': { houses: 9, half: 3, cut: 4, wall: 'pequena' },
  'forte-medio': { houses: 18, half: 3, cut: 4, wall: 'pequena' },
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

export function townLayout(place: Pick<Settlement, 'x' | 'y' | 'faction'>, type: SettlementType): TownLayout {
  const { faction } = place;
  const { houses, half, cut, wall } = TOWN_SIZE[type];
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

  const bounds = { x: MENU_SHIFT - VIEW.width / 2, y: -VIEW.height / 2, width: VIEW.width, height: VIEW.height };
  // Pedras e palmeiras do deserto, bem fora das casas, até o fim das telas largas.
  const outside = scatter({ x: -900, y: -500, width: 1900, height: 1000 }, [])
    .filter((o) => {
      const p = campToScreen(o.tx, o.ty);
      return Math.abs(p.x) > cut * 32 + 90 || Math.abs(p.y) > half * 32 + 70;
    })
    .map((o, i) => ({ ...o, art: i % 6 === 0 ? 'palmeira-0' : 'pedrinha' }));

  return {
    places,
    decor: [
      { art: 'poco', tx: -0.3, ty: 1.35 },
      ...homes,
      ...palms.map(({ x, y }) => ({ art: `palmeira-${at(x, y, 55) < 0.5 ? 0 : 1}`, tx: x, ty: y })),
      ...outside,
    ],
    wall: wall ? `${faction}-muralha-${wall}` : null,
    bounds,
    trodden: {
      areas: [{ x: 0, y: 0, rx: cut * 32 + 50, ry: half * 32 + 20 }],
      paths: [{ from: { x: 0, y: 0 }, to: campToScreen(0, half + 6) }],
    },
  };
}
