import { hash2 } from '../world/noise';
import { TRANSPORTS, TRANSPORT_IDS, type Transport, type TransportCount, type TransportId } from '../items/transports';
import { MAX_MEMBERS, MAX_TRANSPORTS, tentsFor } from './limits';

/**
 * O acampamento da caravana: cada função da gestão é um objeto no chão, clicado para abrir.
 * As posições são em casas isométricas (losango de 64 x 32 px), com (0, 0) no meio do acampamento.
 * O acampamento tem três setores: a área comum no centro (gerenciamento, equipamento, oficina,
 * cargas e fogueira), as barracas dos membros a oeste e os transportes a leste.
 */

export type CampStationId = 'gerenciamento' | 'oficina' | 'equipamento' | 'membros' | 'cargas' | 'transportes';

export interface CampObject {
  /** Nome da arte em public/sprites/acampamento. */
  art: string;
  tx: number;
  ty: number;
}

export interface CampStation {
  id: CampStationId;
  label: string;
  objects: CampObject[];
}

export interface CampTransport {
  id: TransportId;
  tx: number;
  ty: number;
  /** Para onde olha, em oitavos de volta a partir do leste, no sentido horário. */
  heading: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Trodden {
  /** Elipses, pelo centro e pelos raios. */
  areas: { x: number; y: number; rx: number; ry: number }[];
  /** Caminhos retos, de um ponto a outro. */
  paths: { from: { x: number; y: number }; to: { x: number; y: number } }[];
}

export interface CampLayout {
  stations: CampStation[];
  transports: CampTransport[];
  /** Enfeites em volta: não abrem nada. */
  decor: CampObject[];
  /** Tudo por onde a câmera pode andar, em pixels da arte. */
  bounds: Rect;
  /** Onde a areia é pisada: os setores em uso e os caminhos entre eles. */
  trodden: Trodden;
}

/** Artes que o acampamento usa, para carregar uma vez cada. */
export const CAMP_ART = [
  'tenda', 'oficina', 'equipamento', 'fogueira', 'cargas', 'transportes', 'cocho', 'fardo',
  'tronco', 'barraca', 'barraca-1', 'barraca-2', 'pedra-0', 'pedra-1', 'arbusto',
];

/** Onde o personagem do jogador fica, junto da fogueira. */
export const CAMP_PLAYER = { tx: 2.3, ty: 0.7 };

/** A fogueira, no meio da área comum. */
export const CAMP_FIRE: CampObject = { art: 'fogueira', tx: 1.2, ty: 1.2 };

/** Um curral: trave, fardo e cocho, com lugar para três animais. */
const PEN_OBJECTS: CampObject[] = [
  { art: 'transportes', tx: 4.1, ty: -2.3 },
  { art: 'fardo', tx: 5.9, ty: -3.1 },
  { art: 'cocho', tx: 8.1, ty: 0.5 },
];
const PEN_ANIMALS = [
  { tx: 3.5, ty: -0.4, heading: 0 },
  { tx: 6.1, ty: -0.8, heading: 3 },
  { tx: 6.1, ty: 1.9, heading: 1 },
];
/** Onde fica cada curral, em pixels da arte: os mais perto da área comum enchem primeiro. */
const PENS = [
  { x: 340, y: -110 },
  { x: 340, y: 94 },
  { x: 576, y: -110 },
  { x: 576, y: 94 },
];
/** Pátio das carroças e dos veículos, ao sul dos currais, em pixels da arte. O que passar disso não é desenhado. */
const YARD = [0, 1, 2].flatMap((row) => [0, 1, 2, 3].map((col) => ({ x: 470 + col * 150 + (row % 2) * 40, y: 330 + row * 100 })));
/** Ovelhas e cabras soltas ao norte dos currais: um lugar para cada uma, até seis. */
const HERD = [0, 1, 2, 3, 4, 5].map((i) => ({ x: 480 + i * 74, y: -225 + (i % 2) * 38, heading: [1, 3, 0, 2, 4, 3][i] }));
/** As barracas mudam a cor da lona, para o acampamento cheio não repetir a mesma. */
const TENT_ARTS = ['barraca', 'barraca-1', 'barraca-2', 'barraca-2', 'barraca', 'barraca-1'];
/** Onde fica cada barraca, em pixels da arte, na ordem em que são montadas. */
const TENTS = [
  { x: -460, y: 20 },
  { x: -460, y: -110 },
  { x: -460, y: 150 },
  { x: -610, y: -15 },
  { x: -610, y: -145 },
  { x: -610, y: 115 },
];
/** Caminhos de areia pisada da área comum até os setores. */
const PATHS = [
  { from: { x: -60, y: 45 }, to: { x: -450, y: 45 } },
  { from: { x: 60, y: 45 }, to: { x: 530, y: 20 } },
];
/** Folga de areia em volta do acampamento cheio, em pixels da arte. */
const MARGIN = { x: 280, y: 240 };

/** Casa que fica no pixel (x, y) da arte: o inverso de campToScreen. */
export function screenToCamp(x: number, y: number): { tx: number; ty: number } {
  return { tx: (x / 32 + y / 16) / 2, ty: (y / 16 - x / 32) / 2 };
}

/** Setor das barracas: uma para cada 5 membros. */
function tentSector(members: number): CampObject[] {
  return TENTS.slice(0, tentsFor(members)).map((p, i) => ({ art: TENT_ARTS[i], ...screenToCamp(p.x, p.y) }));
}

/** Os transportes de um tipo, um por um. */
const each = (counts: TransportCount, kind: Transport['kind']): TransportId[] =>
  TRANSPORT_IDS.filter((id) => TRANSPORTS[id].kind === kind).flatMap((id) => Array<TransportId>(counts[id] ?? 0).fill(id));

/** Setor dos transportes: um curral para cada 3 animais, o pátio das carroças e dos veículos, e a criação solta. */
function transportSector(counts: TransportCount): { objects: CampObject[]; transports: CampTransport[] } {
  const animals = each(counts, 'animal').slice(0, MAX_TRANSPORTS);
  const pens = PENS.slice(0, Math.max(1, Math.ceil(animals.length / PEN_ANIMALS.length))).map((p) => screenToCamp(p.x, p.y));
  const stalls = pens.flatMap((d) => PEN_ANIMALS.map((c) => ({ ...c, tx: c.tx + d.tx, ty: c.ty + d.ty })));
  return {
    objects: pens.flatMap((d) => PEN_OBJECTS.map((o) => ({ ...o, tx: o.tx + d.tx, ty: o.ty + d.ty }))),
    transports: [
      ...animals.map((id, i) => ({ id, ...stalls[i] })),
      ...[...each(counts, 'vehicle'), ...each(counts, 'cart')]
        .slice(0, YARD.length)
        .map((id, i) => ({ id, ...screenToCamp(YARD[i].x, YARD[i].y), heading: i % 2 ? 3 : 1 })),
      ...each(counts, 'herd')
        .slice(0, HERD.length)
        .map((id, i) => ({ id, ...screenToCamp(HERD[i].x, HERD[i].y), heading: HERD[i].heading })),
    ],
  };
}

const COMMON: CampStation[] = [
  { id: 'gerenciamento', label: 'Gerenciamento', objects: [{ art: 'tenda', tx: -2.35, ty: -1.85 }] },
  { id: 'oficina', label: 'Oficina', objects: [{ art: 'oficina', ...screenToCamp(200, -50) }] },
  { id: 'equipamento', label: 'Equipamento', objects: [{ art: 'equipamento', ...screenToCamp(-200, 10) }] },
  { id: 'cargas', label: 'Cargas', objects: [{ art: 'cargas', ...screenToCamp(130, 116) }] },
];

const toPoints = (list: { tx: number; ty: number }[]) => list.map((o) => campToScreen(o.tx, o.ty));

/** Tudo que o acampamento cheio ocupa: define o tamanho do mapa e onde não vai enfeite. */
function fullCamp(): { x: number; y: number }[] {
  const pens = transportSector({ camelo: MAX_TRANSPORTS });
  const paths = PATHS.flatMap(({ from, to }) =>
    [0, 0.25, 0.5, 0.75, 1].map((t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t })),
  );
  return [...toPoints([...COMMON.flatMap((s) => s.objects), CAMP_FIRE, ...tentSector(MAX_MEMBERS), ...pens.objects, ...pens.transports]), ...YARD, ...HERD, ...paths];
}

/** Elipse de areia pisada em volta de um grupo de objetos. */
function areaAround(points: { x: number; y: number }[]) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, rx: (x1 - x0) / 2 + 100, ry: (y1 - y0) / 2 + 65 };
}

/**
 * Monta o acampamento para a caravana atual. O mapa já tem o tamanho do acampamento cheio,
 * então nada muda de lugar quando a caravana cresce.
 */
export function campLayout(members: number, counts: TransportCount): CampLayout {
  const tents = tentSector(members);
  const { objects, transports } = transportSector(counts);
  const stations: CampStation[] = [
    ...COMMON,
    { id: 'membros', label: 'Membros', objects: tents },
    { id: 'transportes', label: 'Transportes', objects },
  ];
  const full = fullCamp();
  const xs = full.map((p) => p.x);
  const ys = full.map((p) => p.y);
  const x = Math.floor(Math.min(...xs) - MARGIN.x);
  const y = Math.floor(Math.min(...ys) - MARGIN.y);
  const bounds = { x, y, width: Math.ceil(Math.max(...xs) + MARGIN.x) - x, height: Math.ceil(Math.max(...ys) + MARGIN.y) - y };
  const trodden = {
    areas: [toPoints(COMMON.flatMap((s) => s.objects)), toPoints(tents), toPoints([...objects, ...transports])].map(areaAround),
    paths: PATHS,
  };
  return { stations, transports, decor: [{ art: 'tronco', tx: 1.3, ty: -0.15 }, ...scatter(bounds, full)], bounds, trodden };
}

/** Pedras e arbustos espalhados pela areia, sempre nos mesmos lugares e longe dos objetos. */
export function scatter(bounds: Rect, busy: { x: number; y: number }[]): CampObject[] {
  const arts = ['pedra-0', 'pedra-1', 'arbusto', 'arbusto'];
  const out: CampObject[] = [];
  const W = 130;
  const H = 90;
  for (let cy = Math.ceil(bounds.y / H); (cy + 1) * H < bounds.y + bounds.height; cy++) {
    for (let cx = Math.ceil(bounds.x / W); (cx + 1) * W < bounds.x + bounds.width; cx++) {
      if (hash2(cx, cy, 31) > 0.4) continue;
      const x = Math.round((cx + 0.2 + hash2(cx, cy, 32) * 0.6) * W);
      const y = Math.round((cy + 0.2 + hash2(cx, cy, 33) * 0.6) * H);
      if (busy.some((p) => Math.abs(p.x - x) < 110 && Math.abs(p.y - y) < 80)) continue;
      out.push({ art: arts[Math.floor(hash2(cx, cy, 34) * arts.length)], ...screenToCamp(x, y) });
    }
  }
  return out;
}

/** Chão da casa (tx, ty) em pixels da arte, a partir do meio do acampamento. */
export function campToScreen(tx: number, ty: number): { x: number; y: number } {
  return { x: (tx - ty) * 32, y: (tx + ty) * 16 };
}

/** Quanto do acampamento aparece de uma vez, no mínimo, em pixels da arte. O resto se vê arrastando. */
export const CAMP_VIEW = { width: 600, height: 340 };

/** Ampliação inteira que faz essa área caber na tela (nunca menor que 1). */
export function campScale(width: number, height: number): number {
  return Math.max(1, Math.floor(Math.min(width / CAMP_VIEW.width, height / CAMP_VIEW.height)));
}

/** Tamanho com que um pixel da arte começa na tela, no máximo, em pixels do navegador: acima disso ele parece estourado. */
const START_PIXEL = 2.7;

/**
 * Níveis de zoom do acampamento e das localidades, sempre inteiros para os pixels saírem iguais.
 * As medidas são em pixels reais da tela, e `dpr` é quantos deles cabem num pixel do navegador.
 */
export function isoZooms(width: number, height: number, dpr: number): { min: number; max: number; start: number } {
  const fit = campScale(width, height);
  return {
    min: Math.min(fit, Math.max(1, Math.round(dpr))),
    max: fit + 1,
    start: Math.min(fit, Math.max(1, Math.round(START_PIXEL * dpr))),
  };
}
