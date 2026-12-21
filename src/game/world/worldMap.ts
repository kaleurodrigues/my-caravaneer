import { fbm, hash2 } from './noise';
import { TERRAINS, Terrain } from './terrain';

/** Tamanho do mundo em casas (cada casa tem TILE_KM quilômetros). */
export const WORLD_W = 320;
export const WORLD_H = 240;

export interface Region {
  id: number;
  name: string;
  /** Centro aproximado; as fronteiras saem das distâncias até os centros. */
  cx: number;
  cy: number;
  /** Cidade que libera a região quando a caravana chega nela (provisório até haver missões). */
  unlockedBy: string | null;
  elevBias: number;
  duneBias: number;
  saltFlats: boolean;
}

export const REGIONS: Region[] = [
  { id: 0, name: 'Baixada do Sal', cx: 70, cy: 175, unlockedBy: null, elevBias: -0.03, duneBias: -0.05, saltFlats: true },
  { id: 1, name: 'Mar de Dunas', cx: 205, cy: 185, unlockedBy: 'mirante', elevBias: -0.05, duneBias: 0.12, saltFlats: false },
  { id: 2, name: 'Serras Partidas', cx: 130, cy: 60, unlockedBy: 'passo-do-corvo', elevBias: 0.08, duneBias: -0.1, saltFlats: false },
  { id: 3, name: 'Costa Morta', cx: 272, cy: 78, unlockedBy: 'tres-antenas', elevBias: 0.02, duneBias: 0, saltFlats: false },
];

export type SettlementKind = 'cidade' | 'vila';

export interface City {
  id: string;
  name: string;
  kind: SettlementKind;
  x: number;
  y: number;
}

/** Cidades e vilas. Nomes originais, sem relação com outros jogos. */
export const CITIES: City[] = [
  // Baixada do Sal
  { id: 'poco-velho', name: 'Poço Velho', kind: 'cidade', x: 58, y: 182 },
  { id: 'ferrolha', name: 'Ferrolha', kind: 'cidade', x: 92, y: 152 },
  { id: 'vila-sucata', name: 'Vila Sucata', kind: 'vila', x: 101, y: 160 },
  { id: 'salina-branca', name: 'Salina Branca', kind: 'vila', x: 32, y: 214 },
  { id: 'mirante', name: 'Mirante', kind: 'cidade', x: 124, y: 168 },
  { id: 'passo-do-corvo', name: 'Passo do Corvo', kind: 'vila', x: 72, y: 122 },
  // Mar de Dunas
  { id: 'cisterna', name: 'Cisterna', kind: 'cidade', x: 192, y: 190 },
  { id: 'sete-pocos', name: 'Sete Poços', kind: 'vila', x: 200, y: 199 },
  { id: 'duna-torta', name: 'Duna Torta', kind: 'vila', x: 248, y: 214 },
  { id: 'refinaria', name: 'Refinaria', kind: 'cidade', x: 168, y: 222 },
  // Serras Partidas
  { id: 'calcario', name: 'Calcário', kind: 'cidade', x: 108, y: 52 },
  { id: 'ponte-seca', name: 'Ponte Seca', kind: 'vila', x: 152, y: 84 },
  { id: 'tres-antenas', name: 'Três Antenas', kind: 'cidade', x: 192, y: 62 },
  // Costa Morta
  { id: 'porto-areia', name: 'Porto Areia', kind: 'cidade', x: 292, y: 56 },
  { id: 'ferro-velho', name: 'Ferro-Velho', kind: 'vila', x: 262, y: 118 },
  { id: 'farol-cego', name: 'Farol Cego', kind: 'vila', x: 300, y: 146 },
];

export const START_CITY = 'poco-velho';

/** Estradas: raras, só entre lugares muito próximos. */
export const ROADS: [string, string][] = [
  ['ferrolha', 'vila-sucata'],
  ['cisterna', 'sete-pocos'],
];

/** Lagos e oásis colocados à mão: centro, raio do lago e raio da vegetação ao redor. */
const LAKES = [
  { x: 46, y: 196, r: 2.5, green: 5 },
  { x: 186, y: 182, r: 2, green: 5 },
  { x: 120, y: 70, r: 3, green: 5 },
  { x: 230, y: 150, r: 1.5, green: 4 },
  { x: 285, y: 95, r: 3.5, green: 5 },
];

/** Restos de cidades antigas. */
const RUINS = [
  { x: 140, y: 140, r: 4 },
  { x: 250, y: 190, r: 5 },
  { x: 175, y: 40, r: 4 },
  { x: 300, y: 115, r: 4 },
  { x: 30, y: 150, r: 3 },
];

export interface WorldMap {
  width: number;
  height: number;
  terrain: Uint8Array;
  region: Uint8Array;
  /** 1 onde há estrada. */
  road: Uint8Array;
  /** Altitude em [0, 1], usada para o sombreado do relevo. */
  elevation: Float32Array;
}

export const idx = (x: number, y: number) => y * WORLD_W + x;
export const inBounds = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H;

export function cityById(id: string): City | undefined {
  return CITIES.find((c) => c.id === id);
}

export function regionAt(x: number, y: number): number {
  let best = 0;
  let bestD = Infinity;
  for (const r of REGIONS) {
    const jitter = (fbm(x / 30, y / 30, 50 + r.id * 7, 3) - 0.5) * 40;
    const d = Math.hypot(x - r.cx, y - r.cy) + jitter;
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

function baseTerrain(x: number, y: number, region: Region, e: number): Terrain {
  const moisture = fbm(x / 25, y / 25, 23, 4);
  const dunes = fbm(x / 18, y / 18, 37, 3) + region.duneBias;
  if (e > 0.68) return Terrain.Montanha;
  if (e > 0.61) return Terrain.Serra;
  if (region.saltFlats && e < 0.38) return Terrain.Salina;
  if (dunes > 0.6) return Terrain.Dunas;
  if (moisture > 0.66) return Terrain.Cerrado;
  if (e > 0.54) return Terrain.Pedregal;
  return Terrain.Areia;
}

/** Busca em largura pelas casas transitáveis alcançáveis a partir de (sx, sy), só nas regiões permitidas. */
export function reachable(map: WorldMap, sx: number, sy: number, allowed: Set<number>): Uint8Array {
  const seen = new Uint8Array(map.width * map.height);
  const queue = [idx(sx, sy)];
  seen[queue[0]] = 1;
  while (queue.length) {
    const i = queue.pop()!;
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
        queue.push(j);
      }
    }
  }
  return seen;
}

export function isPassable(map: WorldMap, x: number, y: number): boolean {
  const i = idx(x, y);
  return map.road[i] === 1 || TERRAINS[map.terrain[i] as Terrain].speed > 0;
}

/** Ordem em que as regiões podem ser abertas; cada conjunto precisa ser todo navegável a partir do início. */
export const UNLOCK_STAGES: number[][] = [[0], [0, 1], [0, 2], [0, 2, 3]];

function generate(): WorldMap {
  const n = WORLD_W * WORLD_H;
  const map: WorldMap = {
    width: WORLD_W,
    height: WORLD_H,
    terrain: new Uint8Array(n),
    region: new Uint8Array(n),
    road: new Uint8Array(n),
    elevation: new Float32Array(n),
  };

  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const i = idx(x, y);
      const r = REGIONS[regionAt(x, y)];
      let e = fbm(x / 40, y / 40, 11, 5) + r.elevBias;
      // Borda do mundo: uma cordilheira fecha o mapa.
      const edge = Math.min(x, y, WORLD_W - 1 - x, WORLD_H - 1 - y);
      if (edge < 7) e += (7 - edge) * 0.05;
      map.region[i] = r.id;
      map.elevation[i] = e;
      map.terrain[i] = baseTerrain(x, y, r, e);
    }
  }

  const paintDisc = (cx: number, cy: number, radius: number, paint: (x: number, y: number, d: number) => void) => {
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
        if (!inBounds(x, y)) continue;
        // Borda irregular para não parecer um círculo perfeito.
        const d = Math.hypot(x - cx, y - cy) + (hash2(x, y, 91) - 0.5) * 1.2;
        if (d <= radius) paint(x, y, d);
      }
    }
  };

  for (const ruin of RUINS) {
    paintDisc(ruin.x, ruin.y, ruin.r, (x, y) => {
      if (hash2(x, y, 77) < 0.75) map.terrain[idx(x, y)] = Terrain.Ruinas;
    });
  }
  for (const lake of LAKES) {
    paintDisc(lake.x, lake.y, lake.green, (x, y, d) => {
      map.terrain[idx(x, y)] = d <= lake.r ? Terrain.Lago : Terrain.Oasis;
    });
  }

  // Em volta de cada cidade o chão é sempre transitável e não muito lento.
  for (const city of CITIES) {
    paintDisc(city.x, city.y, 2, (x, y) => {
      const i = idx(x, y);
      if (TERRAINS[map.terrain[i] as Terrain].speed < 0.6) map.terrain[i] = Terrain.Areia;
    });
  }

  for (const [a, b] of ROADS) {
    const ca = cityById(a)!;
    const cb = cityById(b)!;
    for (const [x, y] of line(ca.x, ca.y, cb.x, cb.y)) map.road[idx(x, y)] = 1;
  }

  carvePasses(map);
  return map;
}

/**
 * Garante que todas as cidades sejam alcançáveis em cada etapa de desbloqueio,
 * abrindo passagens de serra onde montanhas ou lagos isolam alguma.
 */
function carvePasses(map: WorldMap): void {
  const start = cityById(START_CITY)!;
  for (const stage of UNLOCK_STAGES) {
    const allowed = new Set(stage);
    for (let guard = 0; guard < 20; guard++) {
      const seen = reachable(map, start.x, start.y, allowed);
      const cities = CITIES.filter((c) => allowed.has(map.region[idx(c.x, c.y)]));
      const lost = cities.find((c) => !seen[idx(c.x, c.y)]);
      if (!lost) break;
      const target = cities
        .filter((c) => seen[idx(c.x, c.y)])
        .sort((a, b) => Math.hypot(a.x - lost.x, a.y - lost.y) - Math.hypot(b.x - lost.x, b.y - lost.y))[0];
      for (const [x, y] of line(lost.x, lost.y, target.x, target.y)) {
        const i = idx(x, y);
        if (TERRAINS[map.terrain[i] as Terrain].speed === 0) map.terrain[i] = Terrain.Serra;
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
