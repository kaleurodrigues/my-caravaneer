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
export const WORLD_VERSION = 4;

export interface Region {
  id: number;
  name: string;
  /** Centro aproximado; as fronteiras saem das distâncias até os centros. */
  cx: number;
  cy: number;
  /** Região vizinha de onde se entra nesta (null = região inicial). */
  parent: number | null;
}

export const REGIONS: Region[] = [
  { id: 0, name: 'Baixada do Sal', cx: 170, cy: 630, parent: null },
  { id: 1, name: 'Mar de Dunas', cx: 512, cy: 650, parent: 0 },
  { id: 2, name: 'Serras Partidas', cx: 160, cy: 380, parent: 0 },
  { id: 3, name: 'Planalto Rachado', cx: 500, cy: 390, parent: 2 },
  { id: 4, name: 'Costa Morta', cx: 860, cy: 640, parent: 1 },
  { id: 5, name: 'Vale das Torres', cx: 850, cy: 380, parent: 3 },
  { id: 6, name: 'Ermo Branco', cx: 170, cy: 120, parent: 2 },
  { id: 7, name: 'Cinzal', cx: 510, cy: 120, parent: 3 },
  { id: 8, name: 'Fim da Estrada', cx: 860, cy: 120, parent: 5 },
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
  region: number;
  /** Região que se abre quando a caravana chega aqui. */
  unlocks: number | null;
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

/** Regiões abertas no caminho da inicial até esta (inclusive). */
export function regionChain(id: number): number[] {
  const chain: number[] = [];
  for (let r: number | null = id; r !== null; r = REGIONS[r].parent) chain.unshift(r);
  return chain;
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

/** Distância mínima, em casas, entre localidades (fora as vilas satélite). */
const MIN_SPACING = 34;
/** Localidades comuns por região, além do forte de passagem e das vilas satélite. */
const REGION_TYPES: SettlementType[] = [
  'cidade',
  'vilarejo-grande',
  'vilarejo-medio',
  'vilarejo-medio',
  'vilarejo-pequeno',
  'vilarejo-pequeno',
  'vilarejo-pequeno',
  'forte-pequeno',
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
  const add = (name: string, type: SettlementType, x: number, y: number, unlocks: number | null = null) => {
    let id = slug(name);
    while (list.some((s) => s.id === id)) id += '-2';
    const s: Settlement = { id, name, type, x, y, region: map.region[idx(x, y)], unlocks };
    list.push(s);
    return s;
  };

  // Início: um vilarejo grande perto do centro da primeira região.
  const r0 = REGIONS[0];
  add('Poço Velho', 'vilarejo-grande', r0.cx, r0.cy);
  names.splice(names.indexOf('Poço Velho'), 1);

  // Fortes de passagem: ficam na região de onde se parte, perto da fronteira com a próxima.
  for (const r of REGIONS) {
    if (r.parent === null) continue;
    const p = REGIONS[r.parent];
    const steps = Math.hypot(r.cx - p.cx, r.cy - p.cy);
    let last: [number, number] = [p.cx, p.cy];
    for (let t = 0; t <= steps; t++) {
      const x = Math.round(p.cx + ((r.cx - p.cx) * t) / steps);
      const y = Math.round(p.cy + ((r.cy - p.cy) * t) / steps);
      if (map.region[idx(x, y)] !== p.id) break;
      last = [x, y];
    }
    // Recua um pouco para dentro da região de origem.
    const back = 14 / steps;
    let fx = Math.round(last[0] - (r.cx - p.cx) * back);
    let fy = Math.round(last[1] - (r.cy - p.cy) * back);
    if (map.region[idx(fx, fy)] !== p.id) [fx, fy] = last;
    add(take(forts, r.id), 'forte-medio', fx, fy, r.id);
  }

  // Localidades comuns de cada região.
  for (const r of REGIONS) {
    const types = r.id === 0 ? REGION_TYPES.filter((t) => t !== 'vilarejo-grande') : REGION_TYPES;
    let placed = 0;
    for (let k = 0; k < 3000 && placed < types.length; k++) {
      const x = Math.round(r.cx + (hash2(k, r.id, 601) - 0.5) * 380);
      const y = Math.round(r.cy + (hash2(k, r.id, 602) - 0.5) * 300);
      if (!usable(x, y, r.id, MIN_SPACING)) continue;
      const type = types[placed++];
      add(type.startsWith('forte') ? take(forts, k) : take(names, k + r.id * 31), type, x, y);
    }
  }

  // Cada cidade tem uma vila bem perto, como um bairro de fora.
  for (const city of list.filter((s) => s.type === 'cidade')) {
    for (let k = 0; k < 40; k++) {
      const angle = hash2(k, city.x, 701) * Math.PI * 2;
      const dist = 8 + hash2(k, city.y, 702) * 4;
      const x = Math.round(city.x + Math.cos(angle) * dist);
      const y = Math.round(city.y + Math.sin(angle) * dist);
      if (!usable(x, y, city.region, 7)) continue;
      add(take(names, k + city.x), 'vilarejo-pequeno', x, y);
      break;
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
