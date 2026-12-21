import { fbm, hash2 } from './noise';
import { SETTLEMENT_NAMES, FORT_NAMES } from './names';

/**
 * O mundo é um deserto só de areia: não há terreno nem estradas que mudem a
 * velocidade. O que existe sobre a areia são as regiões (abertas aos poucos)
 * e as localidades, que ficam separadas do chão para poderem mudar de tipo.
 */

/** Tamanho do mundo em casas (cada casa tem TILE_KM quilômetros). */
export const WORLD_W = 1024;
export const WORLD_H = 768;
/** Muda quando o mapa muda de um jeito que invalida posições e névoa salvas. */
export const WORLD_VERSION = 5;

/** As cinco facções que dividem o deserto. Cada uma controla um território e tem seu estilo de construção. */
export const FACTIONS = ['nomades', 'xerifes', 'aguadeiros', 'sucateiros', 'legiao'] as const;
export type Faction = (typeof FACTIONS)[number];

/** Cor de cada facção na visão política do mapa. */
export const FACTION_COLORS: Record<Faction, number> = {
  nomades: 0xd9822b,
  xerifes: 0x2f5fd8,
  aguadeiros: 0x1f9ea3,
  sucateiros: 0x7d9a35,
  legiao: 0xa83a3a,
};

export interface Region {
  id: number;
  /** Facção que controla o território. */
  faction: Faction;
  name: string;
  /** Centro aproximado; as fronteiras saem das distâncias até os centros. */
  cx: number;
  cy: number;
  /** Quanto as localidades podem se afastar do centro, em casas (x e y). */
  spread: [number, number];
}

/**
 * Territórios das facções: os Xerifes no centro e as outras nos quatro cantos.
 * Não há regiões fechadas: a caravana vai para onde quiser desde o começo.
 */
export const REGIONS: Region[] = [
  { id: 0, faction: 'nomades', name: 'Nômades do Vento', cx: 205, cy: 600, spread: [300, 230] },
  { id: 1, faction: 'xerifes', name: 'Xerifes', cx: 512, cy: 384, spread: [250, 190] },
  { id: 2, faction: 'aguadeiros', name: 'Aguadeiros', cx: 819, cy: 600, spread: [300, 230] },
  { id: 3, faction: 'sucateiros', name: 'Sucateiros', cx: 819, cy: 168, spread: [300, 230] },
  { id: 4, faction: 'legiao', name: 'Legião Cinza', cx: 205, cy: 168, spread: [300, 230] },
];

/** Tipos de localidade. Vilarejos podem crescer até virar cidade; o tipo fica no save. */
export const SETTLEMENT_TYPES = [
  'vilarejo-pequeno',
  'vilarejo-medio',
  'vilarejo-grande',
  'cidade',
  'forte-pequeno',
  'forte-medio',
] as const;
export type SettlementType = (typeof SETTLEMENT_TYPES)[number];

export const SETTLEMENT_LABELS: Record<SettlementType, string> = {
  'vilarejo-pequeno': 'Vilarejo pequeno',
  'vilarejo-medio': 'Vilarejo médio',
  'vilarejo-grande': 'Vilarejo grande',
  cidade: 'Cidade',
  'forte-pequeno': 'Forte pequeno',
  'forte-medio': 'Forte médio',
};

/** Ordem de crescimento de um vilarejo. */
export const GROWTH: SettlementType[] = ['vilarejo-pequeno', 'vilarejo-medio', 'vilarejo-grande', 'cidade'];

export interface Settlement {
  id: string;
  name: string;
  /** Tipo inicial; o atual vem do save (WorldSession.settlementType). */
  type: SettlementType;
  x: number;
  y: number;
  /** Território (índice em REGIONS) e, com ele, a facção dona do lugar. */
  region: number;
  faction: Faction;
}

export interface WorldMap {
  width: number;
  height: number;
  region: Uint8Array;
  settlements: Settlement[];
}

export const START_ID = 'poco-velho';

export const idx = (x: number, y: number) => y * WORLD_W + x;
export const inBounds = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H;

/** Região de cada casa: centro mais próximo, com o espaço distorcido para as fronteiras ficarem orgânicas. */
export function regionAt(x: number, y: number): number {
  const wx = x + (fbm(x / 70, y / 70, 50, 3) - 0.5) * 160;
  const wy = y + (fbm(x / 70, y / 70, 57, 3) - 0.5) * 160;
  let best = 0;
  let bestD = Infinity;
  for (const r of REGIONS) {
    const d = (wx - r.cx) ** 2 + (wy - r.cy) ** 2;
    if (d < bestD) {
      bestD = d;
      best = r.id;
    }
  }
  return best;
}

/** Linha de Bresenham entre duas casas, incluindo as pontas. */
export function line(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const out: [number, number][] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push([x0, y0]);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
  return out;
}

/** Casas alcançáveis a partir de (sx, sy) andando só pelas regiões permitidas. */
export function reachable(map: WorldMap, sx: number, sy: number, allowed: Set<number>): Uint8Array {
  const seen = new Uint8Array(map.width * map.height);
  const stack = [idx(sx, sy)];
  seen[stack[0]] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % WORLD_W;
    const y = (i / WORLD_W) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inBounds(nx, ny)) continue;
        const j = idx(nx, ny);
        if (seen[j] || !allowed.has(map.region[j])) continue;
        seen[j] = 1;
        stack.push(j);
      }
    }
  }
  return seen;
}

/** Distância mínima, em casas, entre localidades. */
const MIN_SPACING = 60;
/** Localidades de cada facção: todas têm o mesmo conjunto. */
export const FACTION_TYPES: SettlementType[] = [
  'cidade',
  'forte-medio',
  'forte-pequeno',
  'vilarejo-grande',
  'vilarejo-grande',
  'vilarejo-medio',
  'vilarejo-medio',
  'vilarejo-pequeno',
  'vilarejo-pequeno',
  'vilarejo-pequeno',
];

function slug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function generate(): WorldMap {
  const map: WorldMap = {
    width: WORLD_W,
    height: WORLD_H,
    region: new Uint8Array(WORLD_W * WORLD_H),
    settlements: [],
  };
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) map.region[idx(x, y)] = regionAt(x, y);
  }
  joinEnclaves(map);
  placeSettlements(map);
  return map;
}

/**
 * A distorção das fronteiras pode deixar pedacinhos de uma região ilhados dentro de outra.
 * Esses pedaços passam a pertencer à região em volta, para toda região ser um bloco só.
 */
function joinEnclaves(map: WorldMap): void {
  for (const r of REGIONS) {
    const main = reachable(map, r.cx, r.cy, new Set([r.id]));
    for (let i = 0; i < map.region.length; i++) {
      if (map.region[i] !== r.id || main[i]) continue;
      // Procura um vizinho de outra região e adota a região dele.
      const x = i % WORLD_W;
      const y = (i / WORLD_W) | 0;
      for (let d = 1; d < 400; d++) {
        const candidates: [number, number][] = [[x - d, y], [x + d, y], [x, y - d], [x, y + d]];
        const hit = candidates.find(([cx, cy]) => inBounds(cx, cy) && map.region[idx(cx, cy)] !== r.id);
        if (hit) {
          map.region[i] = map.region[idx(hit[0], hit[1])];
          break;
        }
      }
    }
  }
}

function placeSettlements(map: WorldMap): void {
  const list = map.settlements;
  const names = [...SETTLEMENT_NAMES];
  const forts = [...FORT_NAMES];
  const take = (pool: string[], seed: number) => pool.splice(Math.floor(hash2(seed, pool.length, 501) * pool.length), 1)[0];
  const usable = (x: number, y: number, region: number, spacing: number) => {
    if (!inBounds(x, y)) return false;
    const edge = Math.min(x, y, WORLD_W - 1 - x, WORLD_H - 1 - y);
    if (edge < 14 || map.region[idx(x, y)] !== region) return false;
    return list.every((s) => Math.hypot(s.x - x, s.y - y) >= spacing);
  };
  const add = (name: string, type: SettlementType, x: number, y: number) => {
    let id = slug(name);
    while (list.some((s) => s.id === id)) id += '-2';
    const region = map.region[idx(x, y)];
    const s: Settlement = { id, name, type, x, y, region, faction: REGIONS[region].faction };
    list.push(s);
    return s;
  };

  // Início: Poço Velho, um vilarejo grande dos Nômades do Vento, perto do centro do território.
  const r0 = REGIONS[0];
  add('Poço Velho', 'vilarejo-grande', r0.cx, r0.cy);
  names.splice(names.indexOf('Poço Velho'), 1);

  for (const r of REGIONS) {
    const types = [...FACTION_TYPES];
    if (r.id === 0) types.splice(types.indexOf('vilarejo-grande'), 1);
    let placed = 0;
    // Se faltar espaço, a distância mínima vai diminuindo até todas caberem.
    for (let spacing = MIN_SPACING; placed < types.length && spacing >= 20; spacing -= 10) {
      for (let k = 0; k < 4000 && placed < types.length; k++) {
        const x = Math.round(r.cx + (hash2(k, r.id, 601 + spacing) - 0.5) * 2 * r.spread[0]);
        const y = Math.round(r.cy + (hash2(k, r.id, 602 + spacing) - 0.5) * 2 * r.spread[1]);
        if (!usable(x, y, r.id, spacing)) continue;
        const type = types[placed++];
        add(type.startsWith('forte') ? take(forts, k) : take(names, k + r.id * 31), type, x, y);
      }
    }
  }
}

let cached: WorldMap | null = null;

/** O mapa do mundo, gerado uma vez e sempre igual. */
export function getWorldMap(): WorldMap {
  cached ??= generate();
  return cached;
}

export function settlementById(id: string): Settlement | undefined {
  return getWorldMap().settlements.find((s) => s.id === id);
}

/** Uma localidade ocupa a sua casa e as vizinhas. */
export function settlementAt(x: number, y: number): Settlement | undefined {
  return getWorldMap().settlements.find((s) => Math.abs(s.x - x) <= 1 && Math.abs(s.y - y) <= 1);
}
