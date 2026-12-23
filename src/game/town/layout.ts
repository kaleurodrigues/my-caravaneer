import { campToScreen, scatter, screenToCamp, type CampObject, type Rect, type Trodden } from '../camp/layout';
import { hash2 } from '../world/noise';
import { PLACE_LABELS, townPlaces, type TownPlaceId } from '../world/shops';
import type { Faction, Settlement, SettlementType } from '../world/worldMap';
import { FORT_PLANS, MARKS, STREETS, TOWN_PLANS, type FortPlan, type Mark, type Streets, type TownPlan } from './plans';

/**
 * A localidade vista de longe, inteira numa tela, no conceito das cidades do Caravaneer 2. O tipo
 * manda na quantidade de casas, a facção na arquitetura, e a planta de cada uma (plans.ts) no
 * traçado das ruas e nos marcos, para nenhuma ser igual a outra. As cidades têm muralha; os fortes
 * são militares, com muralha quadrada, torre central e quartéis. Um marcador fica sobre cada
 * serviço. Posições em casas isométricas, como no acampamento.
 */

/** Loja ou serviço com marcador. */
export interface TownPlace {
  id: TownPlaceId;
  label: string;
  object: CampObject;
}

export interface TownLayout {
  places: TownPlace[];
  /** Casas, marcos e enfeites: não abrem nada. */
  decor: CampObject[];
  /** Artes das duas metades da muralha: a de trás e a da frente das casas. */
  wall: [back: string, front: string] | null;
  bounds: Rect;
  trodden: Trodden;
}

const FACTIONS: Faction[] = ['nomades', 'aguadeiros', 'xerifes', 'sucateiros', 'legiao'];
/** Quantos desenhos de casa cada facção tem: os de número par são um modelo e os ímpares, o outro. */
const HOUSE_KINDS = 14;

function markArt(mark: Mark): string {
  return mark === 'poco' ? mark : `marco-${mark}`;
}
export const TOWN_ART = [
  ...FACTIONS.flatMap((f) =>
    [
      ...Array.from({ length: HOUSE_KINDS }, (_, i) => `casa-${i}`),
      'mercado',
      ...[0, 1, 2].flatMap((w) => [`muralha-${w}-fundo`, `muralha-${w}-frente`]),
      ...['pequeno', 'medio'].flatMap((t) => [`forte-${t}-fundo`, `forte-${t}-frente`, `forte-${t}-frente-1`]),
      'torre-pequeno', 'torre-medio', 'quartel-0', 'quartel-1',
    ].map((a) => `${f}-${a}`),
  ),
  ...(Object.keys(MARKS) as Mark[]).map(markArt),
  'treino', 'palmeira-0', 'palmeira-1', 'pedrinha',
];

/** Quantas casas cada tipo tem. */
export const TOWN_SIZE: Record<Exclude<SettlementType, FortType>, number> = {
  'vilarejo-pequeno': 5,
  'vilarejo-medio': 11,
  'vilarejo-grande': 20,
  cidade: 44,
};

type FortType = 'forte-pequeno' | 'forte-medio';
type Spot = [tx: number, ty: number];

/** Metade do lado da muralha de cada forte, em casas, e quantos quartéis tem. */
export const FORT_SIZE: Record<FortType, { half: number; barracks: number; tower: number }> = {
  'forte-pequeno': { half: 86 / 32, barracks: 2, tower: 0.75 },
  'forte-medio': { half: 100 / 32, barracks: 5, tower: 0.92 },
};

/** Contornos das muralhas, em voxels, com o meio do portão (os pontos de tools/13_cidades.py). */
const WALLS: { corners: Spot[]; gate: Spot }[] = [
  { corners: [[154, -70], [154, 70], [70, 154], [-70, 154], [-154, 70], [-154, -70], [-70, -154], [70, -154]], gate: [0, 154] },
  { corners: [[190, -30], [190, 48], [128, 110], [-30, 110], [-190, 30], [-190, -48], [-128, -110], [30, -110]], gate: [49, 110] },
  { corners: [[168, -52], [118, 104], [-20, 158], [-160, 50], [-120, -110], [40, -160]], gate: [-90, 104] },
];
const VOXELS = 32;

/** O menu lateral cobre a direita da tela: a localidade fica no meio do que sobra. */
const MENU_SHIFT = 78;
/** Parte da cena que precisa caber na tela (a menor que o acampamento também usa). */
const VIEW = { width: 600, height: 340 };
const BOUNDS: Rect = { x: MENU_SHIFT - VIEW.width / 2, y: -VIEW.height / 2, width: VIEW.width, height: VIEW.height };

/** Espaço no chão: centro e metade de cada lado, em casas. */
interface Plot {
  x: number;
  y: number;
  hx: number;
  hy: number;
}
const HOUSE = 0.42;
const MARKET = { hx: 0.75, hy: 0.5 };
const overlaps = (a: Plot, b: Plot) => Math.abs(a.x - b.x) < a.hx + b.hx && Math.abs(a.y - b.y) < a.hy + b.hy;

/** Procura lugar livre a partir de um ponto, em voltas cada vez maiores. */
function findPlot(at: Spot, size: { hx: number; hy: number }, busy: Plot[], fits: (p: Plot) => boolean): Plot | null {
  for (let radius = 0; radius < 5; radius += 0.2) {
    const steps = radius === 0 ? 1 : 16;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const plot = { x: at[0] + Math.cos(a) * radius, y: at[1] + Math.sin(a) * radius, ...size };
      if (fits(plot) && !busy.some((b) => overlaps(b, plot))) return plot;
    }
  }
  return null;
}

/** Dentro da muralha, longe dela pelo menos `margin` casas. Os cantos vêm no sentido do relógio. */
function insideWall(corners: Spot[], x: number, y: number, margin: number): boolean {
  return corners.every(([ax, ay], i) => {
    const [bx, by] = corners[(i + 1) % corners.length];
    const [dx, dy] = [bx - ax, by - ay];
    return (dx * (y * VOXELS - ay) - dy * (x * VOXELS - ax)) / Math.hypot(dx, dy) > margin * VOXELS;
  });
}

interface StreetRules {
  market: Spot;
  /** Onde os marcos ficam, do principal para os outros; quem não couber vai para o lado. */
  marks: Spot[];
  /** As ruas valem também nas cidades; sem isso, as cidades enchem todos os lugares. */
  strict?: boolean;
  /** Quais lugares podem ter casa. */
  lot: (x: number, y: number) => boolean;
  /** Ordem em que os lugares são ocupados, do menor para o maior. */
  order: (x: number, y: number) => number;
}

const DISTRICTS: Spot[] = [[-2, -1.4], [1.7, -2], [1.4, 2]];
const STREET_RULES: Record<Streets, StreetRules> = {
  praca: {
    strict: true,
    market: [-0.4, -0.6],
    marks: [[0, 0.9], [2.6, -1.6], [-2.4, 1.8]],
    lot: (x, y) => Math.abs(x) > 1 || Math.abs(y) > 1,
    order: (x, y) => Math.hypot(x, y),
  },
  rua: {
    strict: true,
    market: [0, 0],
    marks: [[0, -2], [0, 2.4], [2.6, 0]],
    lot: (x) => x !== 0,
    order: (x, y) => Math.abs(x) * 2 + Math.abs(y) * 0.8,
  },
  cruz: {
    strict: true,
    market: [0, 0],
    marks: [[1.6, 1.5], [1.7, -1.6], [-1.6, 1.7]],
    lot: (x, y) => x !== 0 && y !== 0,
    order: (x, y) => Math.max(Math.abs(x), Math.abs(y)) + Math.min(Math.abs(x), Math.abs(y)) * 0.5,
  },
  anel: {
    strict: true,
    market: [2.3, 0.6],
    marks: [[0, 0], [-1.4, 2.6], [0.6, -2.8]],
    lot: (x, y) => Math.hypot(x, y) > 1.5,
    order: (x, y) => Math.abs(Math.hypot(x, y) - 2.2) * 2,
  },
  leque: {
    market: [-0.3, -0.3],
    marks: [[1.6, 1.4], [2.6, -1.2], [-1.4, 2.6]],
    lot: (x, y) => x + y <= 0,
    order: (x, y) => Math.hypot(x + 0.6, y + 0.6) + Math.max(0, x + y + 1),
  },
  bairros: {
    strict: true,
    market: [0, 0],
    marks: [[-1.2, 1.4], [3, 0.2], [0, -2.4]],
    lot: (x, y) => Math.abs(x) > 0.5 || Math.abs(y) > 1,
    order: (x, y) => Math.min(...DISTRICTS.map(([a, b]) => Math.hypot(x - a, y - b))) * 2,
  },
  espalhado: {
    market: [0, 0],
    marks: [[1.8, -1.2], [-1.5, 1.8], [2, 2]],
    lot: (x, y) => (x + y) % 2 === 0,
    order: (x, y) => Math.hypot(x, y) * 0.7,
  },
};

/** Planta de uma localidade que não está na lista: sorteada pela posição. */
function randomPlan(place: Pick<Settlement, 'x' | 'y'>): TownPlan {
  const pick = <T,>(list: readonly T[], salt: number) => list[Math.floor(hash2(place.x, place.y, salt) * list.length)];
  const marks = Object.keys(MARKS) as Mark[];
  return { streets: pick(STREETS, 60), marks: [pick(marks, 61), pick(marks, 62)], turned: hash2(place.x, place.y, 63) < 0.5, wall: pick([0, 1, 2] as const, 64) };
}

/** Pedras e palmeiras do deserto, fora do lugar ocupado, até o fim das telas largas. */
function desert(place: Pick<Settlement, 'x' | 'y'>, rx: number, ry: number): CampObject[] {
  // Cada localidade olha para um pedaço diferente do mesmo deserto sorteado.
  const shift = { x: (place.x % 97) * 1300, y: (place.y % 89) * 900 };
  return scatter({ x: shift.x - 900, y: shift.y - 500, width: 1900, height: 1000 }, [])
    .map((o, i) => {
      const p = campToScreen(o.tx, o.ty);
      return { x: p.x - shift.x, y: p.y - shift.y, art: i % 6 === 0 ? 'palmeira-0' : 'pedrinha' };
    })
    .filter((p) => Math.abs(p.x) > rx || Math.abs(p.y) > ry)
    .map(({ x, y, art }) => ({ art, ...screenToCamp(x, y) }));
}

type Place = Pick<Settlement, 'x' | 'y' | 'faction' | 'name'>;
const put = (art: string, p: { x: number; y: number }): CampObject => ({ art, tx: p.x, ty: p.y });

/**
 * Dá um prédio a cada loja e serviço (tirando-o da lista), com os marcadores separados: vale o prédio
 * mais perto do mercado que deixe espaço para eles.
 */
function assignPlaces(ids: TownPlaceId[], stall: CampObject, buildings: CampObject[]): TownPlace[] {
  const places: TownPlace[] = [{ id: 'mercado', label: PLACE_LABELS.mercado, object: stall }];
  // O marcador é mais alto do que largo, então a distância na vertical pesa menos.
  const gap = (a: CampObject, b: CampObject) => {
    const [p, q] = [campToScreen(a.tx, a.ty), campToScreen(b.tx, b.ty)];
    return Math.hypot(p.x - q.x, (p.y - q.y) * 0.8);
  };
  const near = (b: CampObject) => Math.min(...places.map((p) => gap(b, p.object)));
  for (const id of ids.filter((i) => i !== 'mercado')) {
    let best: CampObject | undefined;
    for (const space of [70, 55, 42]) {
      const free = buildings.filter((b) => near(b) >= space);
      if (free.length) best = free.reduce((a, b) => (gap(b, stall) < gap(a, stall) ? b : a));
      if (best) break;
    }
    best ??= buildings.reduce((a, b) => (near(b) > near(a) ? b : a));
    buildings.splice(buildings.indexOf(best), 1);
    places.push({ id, label: PLACE_LABELS[id], object: best });
  }
  return places;
}

function fortLayout(place: Place, type: FortType): TownLayout {
  const { faction } = place;
  const { half, barracks, tower } = FORT_SIZE[type];
  const plan: FortPlan = FORT_PLANS[place.name] ?? { tower: [-1, -1], rows: 'cantos', marks: ['poco'] };
  const inner = half - 0.35;
  const fits = (p: Plot) => Math.abs(p.x) + p.hx <= inner && Math.abs(p.y) + p.hy <= inner;
  // A passagem do portão até o meio do pátio fica livre.
  const lane = plan.turned ? { x: half - 0.7, y: 0, hx: 0.7, hy: 0.45 } : { x: 0, y: half - 0.7, hx: 0.45, hy: 0.7 };
  const busy: Plot[] = [lane];
  const take = (at: Spot, size: { hx: number; hy: number }) => {
    const plot = findPlot(at, size, busy, fits);
    if (plot) busy.push(plot);
    return plot;
  };
  const reach = inner - tower;
  const keep = take([plan.tower[0] * reach, plan.tower[1] * reach], { hx: tower, hy: tower })!;
  const stall = take([1.3, 0.8], MARKET)!;
  const decor = [put(`${faction}-torre-${type === 'forte-medio' ? 'medio' : 'pequeno'}`, keep)];

  // Quartéis em fileiras, dos muros de trás para a frente.
  const long = { hx: 0.82, hy: 0.42 };
  const rows: { plot: Plot; kind: 0 | 1 }[] = [];
  for (let line = -inner + long.hy; line < inner; line += 0.98) {
    for (let along = inner - long.hx; along > -inner; along -= 1.68) {
      if (plan.rows !== 'y') rows.push({ plot: { x: along, y: line, ...long }, kind: 0 });
      if (plan.rows !== 'x') rows.push({ plot: { x: line, y: along, hx: long.hy, hy: long.hx }, kind: 1 });
    }
  }
  const quarters: CampObject[] = [];
  let left = barracks;
  for (const { plot, kind } of rows) {
    if (left === 0) break;
    if (!fits(plot) || busy.some((b) => overlaps(b, plot))) continue;
    busy.push(plot);
    quarters.push(put(`${faction}-quartel-${kind}`, plot));
    left--;
  }
  const extras: [string, Spot, { hx: number; hy: number }][] = [
    ...plan.marks.map((m): [string, Spot, { hx: number; hy: number }] => [markArt(m), [0, 0.2], { hx: MARKS[m][0], hy: MARKS[m][1] }]),
    ['treino', [1.2, 1.7], { hx: 0.85, hy: 0.25 }],
  ];
  for (const [art, at, size] of extras) {
    const plot = take(at, size);
    if (plot) decor.push(put(art, plot));
  }

  const places = assignPlaces(townPlaces(place, type), put(`${faction}-mercado`, stall), quarters);
  return {
    places,
    decor: [...decor, ...quarters, ...desert(place, half * 64 + 90, half * 32 + 70)],
    wall: [`${faction}-${type}-fundo`, `${faction}-${type}-frente${plan.turned ? '-1' : ''}`],
    bounds: BOUNDS,
    trodden: {
      areas: [{ x: 0, y: 0, rx: half * 64 + 30, ry: half * 32 + 20 }],
      paths: [{ from: { x: 0, y: 0 }, to: plan.turned ? campToScreen(half + 6, 0) : campToScreen(0, half + 6) }],
    },
  };
}

export function townLayout(place: Place, type: SettlementType): TownLayout {
  if (type === 'forte-pequeno' || type === 'forte-medio') return fortLayout(place, type);
  const { faction } = place;
  const plan = TOWN_PLANS[place.name] ?? randomPlan(place);
  const rules = STREET_RULES[plan.streets];
  const at = (x: number, y: number, salt: number) => hash2(place.x * 31 + x, place.y * 17 + y, salt);
  const swap = ([x, y]: Spot): Spot => (plan.turned ? [y, x] : [x, y]);
  const wall = type === 'cidade' ? WALLS[plan.wall ?? 0] : null;
  const inside = (x: number, y: number, margin: number) =>
    wall
      ? insideWall(wall.corners, x, y, margin)
      : Math.abs(x - y) <= 6.3 - margin && Math.abs(x + y) <= 6.6 - margin;
  const fits = (p: Plot) => [-1, 1].every((i) => [-1, 1].every((j) => inside(p.x + p.hx * i, p.y + p.hy * j, 0.2)));

  // A rua que vai do mercado até a saída fica sem nada.
  const gate: Spot = wall ? [wall.gate[0] / VOXELS, wall.gate[1] / VOXELS] : swap([0, 4]);
  const market: Plot = { x: swap(rules.market)[0], y: swap(rules.market)[1], ...MARKET };
  const onStreet = (x: number, y: number) => {
    const [dx, dy] = [gate[0] - market.x, gate[1] - market.y];
    const t = Math.min(1, Math.max(0, ((x - market.x) * dx + (y - market.y) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - market.x - dx * t, y - market.y - dy * t) < 0.6;
  };

  const busy: Plot[] = [market];
  const marks: CampObject[] = [];
  plan.marks.forEach((mark, i) => {
    const [hx, hy] = MARKS[mark];
    const base = rules.marks[i % rules.marks.length];
    const plot = findPlot(swap(base), { hx, hy }, busy, fits);
    if (!plot) return;
    busy.push(plot);
    marks.push(put(markArt(mark), plot));
  });

  // Nos vilarejos nenhuma casa fica logo na frente do mercado ou de um marco, para não o esconder.
  const hides = (x: number, y: number) =>
    busy.some((b) => {
      const [front, spot] = [campToScreen(x, y), campToScreen(b.x + b.hx, b.y + b.hy)];
      return Math.abs(front.x - spot.x) < 30 && front.y > spot.y && front.y - spot.y < 34;
    });

  const lots: { x: number; y: number; order: number }[] = [];
  // Nas cidades as casas ficam mais juntas.
  const step = wall ? 0.88 : 1;
  for (let row = -7; row <= 7; row++) {
    for (let col = -7; col <= 7; col++) {
      const [px, py] = swap([col, row]);
      const [x, y] = [col * step, row * step];
      const plot = { x, y, hx: HOUSE, hy: HOUSE };
      if (!inside(x, y, wall ? 0.5 : 0.4) || !(rules.lot(px, py) || (wall && !rules.strict)) || busy.some((b) => overlaps(b, plot))) continue;
      if (!wall && hides(x, y)) continue;
      if (wall && (onStreet(x, y) || x - y < -6)) continue; // o canto esquerdo encosta na beira da tela
      lots.push({ x, y, order: rules.order(px, py) + at(x, y, 50) * 1.4 });
    }
  }
  lots.sort((a, b) => a.order - b.order);
  // Cada lugar prefere um dos dois modelos de casa e tem mais ou menos palmeiras.
  const model = 0.25 + at(0, 0, 56) * 0.5;
  // Os desenhos se revezam, para não repetir casas iguais lado a lado.
  const pairs = HOUSE_KINDS / 2;
  const first = Math.floor(at(0, 0, 57) * pairs);
  const homes = lots.slice(0, TOWN_SIZE[type]).map(({ x, y }, i) => ({
    art: `${faction}-casa-${(at(x, y, 51) < model ? 0 : 1) + ((first + i) % pairs) * 2}`,
    tx: x + (at(x, y, 52) - 0.5) * 0.14,
    ty: y + (at(x, y, 53) - 0.5) * 0.14,
  }));
  // Poucas palmeiras, fora do alinhamento das casas.
  const palms = lots
    .slice(TOWN_SIZE[type])
    .sort((a, b) => at(a.x, a.y, 54) - at(b.x, b.y, 54))
    .slice(0, Math.floor(at(0, 0, 58) * 8))
    .map(({ x, y }) => ({ art: `palmeira-${at(x, y, 55) < 0.5 ? 0 : 1}`, tx: x + (at(x, y, 59) - 0.5) * 0.7, ty: y + (at(x, y, 60) - 0.5) * 0.7 }));

  // O tamanho da localidade conta também as casas que viram loja.
  const ends = [...homes, ...marks].map((o) => campToScreen(o.tx, o.ty));
  const places = assignPlaces(townPlaces(place, type), put(`${faction}-mercado`, market), homes);

  // O deserto começa onde a localidade termina.
  const rx = wall ? 220 : Math.max(...ends.map((p) => Math.abs(p.x))) + 50;
  const ry = wall ? 125 : Math.max(...ends.map((p) => Math.abs(p.y))) + 30;
  return {
    places,
    decor: [
      ...marks,
      ...homes,
      ...palms,
      ...desert(place, rx + 50, ry + 50),
    ],
    wall: wall ? [`${faction}-muralha-${plan.wall ?? 0}-fundo`, `${faction}-muralha-${plan.wall ?? 0}-frente`] : null,
    bounds: BOUNDS,
    trodden: {
      areas: [{ x: 0, y: 0, rx, ry }],
      paths: [{ from: campToScreen(market.x, market.y), to: campToScreen(gate[0] * 2.5, gate[1] * 2.5) }],
    },
  };
}
