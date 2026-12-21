import { fbm, hash2 } from './noise';
import { TERRAINS, Terrain } from './terrain';
import { SETTLEMENT_NAMES, FORT_NAMES } from './names';

/** Tamanho do mundo em casas (cada casa tem TILE_KM quilômetros). */
export const WORLD_W = 1024;
export const WORLD_H = 768;
/** Muda quando o mapa muda de um jeito que invalida posições e névoa salvas. */
export const WORLD_VERSION = 3;

export interface Region {
  id: number;
  name: string;
  /** Centro aproximado; as fronteiras saem das distâncias até os centros. */
  cx: number;
  cy: number;
  /** Região vizinha de onde se entra nesta (null = região inicial). */
  parent: number | null;
  elevBias: number;
  duneBias: number;
  moistBias: number;
  saltFlats: boolean;
}

export const REGIONS: Region[] = [
  { id: 0, name: 'Baixada do Sal', cx: 170, cy: 630, parent: null, elevBias: -0.03, duneBias: -0.04, moistBias: 0, saltFlats: true },
  { id: 1, name: 'Mar de Dunas', cx: 512, cy: 650, parent: 0, elevBias: -0.05, duneBias: 0.13, moistBias: -0.05, saltFlats: false },
  { id: 2, name: 'Serras Partidas', cx: 160, cy: 380, parent: 0, elevBias: 0.08, duneBias: -0.1, moistBias: 0.03, saltFlats: false },
  { id: 3, name: 'Planalto Rachado', cx: 500, cy: 390, parent: 2, elevBias: 0.03, duneBias: -0.03, moistBias: -0.02, saltFlats: true },
  { id: 4, name: 'Costa Morta', cx: 860, cy: 640, parent: 1, elevBias: -0.02, duneBias: 0.04, moistBias: 0.04, saltFlats: false },
  { id: 5, name: 'Vale das Torres', cx: 850, cy: 380, parent: 3, elevBias: 0.02, duneBias: 0, moistBias: 0.08, saltFlats: false },
  { id: 6, name: 'Ermo Branco', cx: 170, cy: 120, parent: 2, elevBias: 0, duneBias: 0.02, moistBias: -0.04, saltFlats: true },
  { id: 7, name: 'Cinzal', cx: 510, cy: 120, parent: 3, elevBias: 0.05, duneBias: -0.05, moistBias: -0.08, saltFlats: false },
  { id: 8, name: 'Fim da Estrada', cx: 860, cy: 120, parent: 5, elevBias: 0.04, duneBias: 0.05, moistBias: 0, saltFlats: false },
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
  terrain: Uint8Array;
  region: Uint8Array;
  /** 1 onde há estrada. */
  road: Uint8Array;
  /** Altitude em [0, 1], usada para o sombreado do relevo. */
  elevation: Float32Array;
  settlements: Settlement[];
  roads: [string, string][];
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

export function isPassable(map: WorldMap, x: number, y: number): boolean {
  const i = idx(x, y);
  return map.road[i] === 1 || TERRAINS[map.terrain[i] as Terrain].speed > 0;
}

/** Regiões abertas no caminho da inicial até esta (inclusive). */
export function regionChain(id: number): number[] {
  const chain: number[] = [];
  for (let r: number | null = id; r !== null; r = REGIONS[r].parent) chain.unshift(r);
  return chain;
}

/** Busca pelas casas transitáveis alcançáveis a partir de (sx, sy), só nas regiões permitidas. */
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
        if (seen[j] || !isPassable(map, nx, ny) || !allowed.has(map.region[j])) continue;
        seen[j] = 1;
        stack.push(j);
      }
    }
  }
  return seen;
}

function baseTerrain(x: number, y: number, region: Region, e: number): Terrain {
  const moisture = fbm(x / 34, y / 34, 23, 5) + region.moistBias;
  const dunes = fbm(x / 24, y / 24, 37, 4) + region.duneBias;
  if (e > 0.68) return Terrain.Montanha;
  if (e > 0.61) return Terrain.Serra;
  if (region.saltFlats && e < 0.37) return Terrain.Salina;
  if (dunes > 0.6) return Terrain.Dunas;
  if (moisture > 0.66) return Terrain.Cerrado;
  if (e > 0.54) return Terrain.Pedregal;
  return Terrain.Areia;
}

function paintDisc(cx: number, cy: number, radius: number, paint: (x: number, y: number, d: number) => void): void {
  for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
    for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
      if (!inBounds(x, y)) continue;
      // Borda irregular para não parecer um círculo perfeito.
      const d = Math.hypot(x - cx, y - cy) + (hash2(x, y, 91) - 0.5) * 1.2;
      if (d <= radius) paint(x, y, d);
    }
  }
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
  const n = WORLD_W * WORLD_H;
  const map: WorldMap = {
    width: WORLD_W,
    height: WORLD_H,
    terrain: new Uint8Array(n),
    region: new Uint8Array(n),
    road: new Uint8Array(n),
    elevation: new Float32Array(n),
    settlements: [],
    roads: [],
  };

  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const i = idx(x, y);
      const r = REGIONS[regionAt(x, y)];
      let e = fbm(x / 70, y / 70, 11, 6) + r.elevBias;
      // Borda do mundo: uma cordilheira fecha o mapa.
      const edge = Math.min(x, y, WORLD_W - 1 - x, WORLD_H - 1 - y);
      if (edge < 8) e += (8 - edge) * 0.05;
      map.region[i] = r.id;
      map.elevation[i] = e;
      map.terrain[i] = baseTerrain(x, y, r, e);
    }
  }

  // Ruínas e oásis espalhados, alguns por região.
  for (const r of REGIONS) {
    for (let k = 0; k < 4; k++) {
      const x = Math.round(r.cx + (hash2(k, r.id, 401) - 0.5) * 260);
      const y = Math.round(r.cy + (hash2(k, r.id, 402) - 0.5) * 200);
      if (!inBounds(x, y) || map.region[idx(x, y)] !== r.id) continue;
      if (k < 2) {
        const radius = 3 + hash2(k, r.id, 403) * 3;
        paintDisc(x, y, radius, (px, py) => {
          if (hash2(px, py, 77) < 0.75) map.terrain[idx(px, py)] = Terrain.Ruinas;
        });
      } else {
        const lake = 1.5 + hash2(k, r.id, 404) * 2;
        paintDisc(x, y, lake + 3, (px, py, d) => {
          map.terrain[idx(px, py)] = d <= lake ? Terrain.Lago : Terrain.Oasis;
        });
      }
    }
  }

  placeSettlements(map);

  // Em volta de cada localidade o chão é transitável e não muito lento.
  for (const s of map.settlements) {
    paintDisc(s.x, s.y, 2, (x, y) => {
      const i = idx(x, y);
      if (TERRAINS[map.terrain[i] as Terrain].speed < 0.6) map.terrain[i] = Terrain.Areia;
    });
  }
  for (const [a, b] of map.roads) {
    const sa = map.settlements.find((s) => s.id === a)!;
    const sb = map.settlements.find((s) => s.id === b)!;
    for (const [x, y] of line(sa.x, sa.y, sb.x, sb.y)) map.road[idx(x, y)] = 1;
  }

  carvePasses(map);
  return map;
}

function placeSettlements(map: WorldMap): void {
  const list = map.settlements;
  const names = [...SETTLEMENT_NAMES];
  const forts = [...FORT_NAMES];
  const take = (pool: string[], seed: number) => pool.splice(Math.floor(hash2(seed, pool.length, 501) * pool.length), 1)[0];
  const usable = (x: number, y: number, region: number, spacing: number) => {
    if (!inBounds(x, y)) return false;
    const edge = Math.min(x, y, WORLD_W - 1 - x, WORLD_H - 1 - y);
    if (edge < 14) return false;
    const i = idx(x, y);
    if (map.region[i] !== region || TERRAINS[map.terrain[i] as Terrain].speed === 0) return false;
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

  // Cada cidade tem uma vila satélite bem perto, ligada por estrada: as únicas estradas do mapa.
  for (const city of list.filter((s) => s.type === 'cidade')) {
    for (let k = 0; k < 40; k++) {
      const angle = hash2(k, city.x, 701) * Math.PI * 2;
      const dist = 8 + hash2(k, city.y, 702) * 4;
      const x = Math.round(city.x + Math.cos(angle) * dist);
      const y = Math.round(city.y + Math.sin(angle) * dist);
      if (!usable(x, y, city.region, 7)) continue;
      const village = add(take(names, k + city.x), 'vilarejo-pequeno', x, y);
      map.roads.push([city.id, village.id]);
      break;
    }
  }
}

/**
 * Garante que todas as localidades sejam alcançáveis assim que a região delas abre,
 * usando só as regiões já abertas, abrindo passagens de serra onde montanhas ou lagos isolam alguma.
 */
function carvePasses(map: WorldMap): void {
  const start = map.settlements.find((s) => s.id === START_ID)!;
  const order = [...REGIONS].sort((a, b) => regionChain(a.id).length - regionChain(b.id).length);
  for (const region of order) {
    const allowed = new Set(regionChain(region.id));
    for (let guard = 0; guard < 60; guard++) {
      const seen = reachable(map, start.x, start.y, allowed);
      const here = map.settlements.filter((s) => allowed.has(s.region));
      const lost = here.find((s) => !seen[idx(s.x, s.y)]);
      if (!lost) break;
      const target = here
        .filter((s) => seen[idx(s.x, s.y)])
        .sort((a, b) => Math.hypot(a.x - lost.x, a.y - lost.y) - Math.hypot(b.x - lost.x, b.y - lost.y))[0];
      for (const [x, y] of line(lost.x, lost.y, target.x, target.y)) {
        const i = idx(x, y);
        if (TERRAINS[map.terrain[i] as Terrain].speed === 0) map.terrain[i] = Terrain.Serra;
        // A passagem precisa ficar dentro das regiões já abertas.
        if (!allowed.has(map.region[i])) map.region[i] = lost.region;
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
