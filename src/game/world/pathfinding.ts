import { BASE_KMH, ROAD_SPEED, TERRAINS, TILE_KM, type Terrain } from './terrain';
import { idx, inBounds, type WorldMap } from './worldMap';

/** Horas para atravessar uma casa; Infinity se for intransitável. */
export function hoursPerTile(map: WorldMap, x: number, y: number): number {
  const i = idx(x, y);
  const speed = map.road[i] ? ROAD_SPEED : TERRAINS[map.terrain[i] as Terrain].speed;
  return speed > 0 ? TILE_KM / (BASE_KMH * speed) : Infinity;
}

/** Custo, em horas, de ir de uma casa a uma vizinha. */
export function stepHours(map: WorldMap, ax: number, ay: number, bx: number, by: number): number {
  const diagonal = ax !== bx && ay !== by;
  return ((hoursPerTile(map, ax, ay) + hoursPerTile(map, bx, by)) / 2) * (diagonal ? Math.SQRT2 : 1);
}

export interface Path {
  /** Casas do caminho, da origem ao destino. */
  tiles: [number, number][];
  hours: number;
}

let buffers: { cost: Float32Array; parent: Int32Array; closed: Uint8Array } | null = null;

const MIN_HOURS = TILE_KM / (BASE_KMH * ROAD_SPEED);

/** Fila de prioridade simples (heap binário) por custo estimado. */
class Heap {
  private items: number[] = [];
  private keys: number[] = [];
  get size() {
    return this.items.length;
  }
  push(item: number, key: number) {
    const a = this.items;
    const k = this.keys;
    a.push(item);
    k.push(key);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= k[i]) break;
      [a[p], a[i]] = [a[i], a[p]];
      [k[p], k[i]] = [k[i], k[p]];
      i = p;
    }
  }
  pop(): number {
    const a = this.items;
    const k = this.keys;
    const top = a[0];
    const lastItem = a.pop()!;
    const lastKey = k.pop()!;
    if (a.length) {
      a[0] = lastItem;
      k[0] = lastKey;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && k[l] < k[m]) m = l;
        if (r < a.length && k[r] < k[m]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        [k[m], k[i]] = [k[i], k[m]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * Caminho mais rápido (A*) em 8 direções, levando em conta o terreno.
 * `canEnter` diz se uma região está liberada. Devolve null se não houver caminho.
 */
export function findPath(
  map: WorldMap,
  from: [number, number],
  to: [number, number],
  canEnter: (region: number) => boolean,
): Path | null {
  const [sx, sy] = from;
  const [tx, ty] = to;
  const ok = (x: number, y: number) =>
    inBounds(x, y) && hoursPerTile(map, x, y) < Infinity && canEnter(map.region[idx(x, y)]);
  if (!ok(tx, ty)) return null;
  if (sx === tx && sy === ty) return { tiles: [[sx, sy]], hours: 0 };

  const n = map.width * map.height;
  // Os vetores são reaproveitados entre buscas: o mapa tem quase 800 mil casas.
  if (!buffers || buffers.cost.length !== n) {
    buffers = { cost: new Float32Array(n), parent: new Int32Array(n), closed: new Uint8Array(n) };
  }
  const { cost, parent, closed } = buffers;
  cost.fill(Infinity);
  parent.fill(-1);
  closed.fill(0);
  const heuristic = (x: number, y: number) => {
    const dx = Math.abs(x - tx);
    const dy = Math.abs(y - ty);
    return (Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy)) * MIN_HOURS;
  };

  const start = idx(sx, sy);
  const goal = idx(tx, ty);
  cost[start] = 0;
  const open = new Heap();
  open.push(start, heuristic(sx, sy));

  while (open.size) {
    const i = open.pop();
    if (closed[i]) continue;
    if (i === goal) break;
    closed[i] = 1;
    const x = i % map.width;
    const y = (i / map.width) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!ok(nx, ny)) continue;
        // Não corta quina entre duas casas bloqueadas.
        if (dx && dy && !ok(x + dx, y) && !ok(x, y + dy)) continue;
        const j = idx(nx, ny);
        if (closed[j]) continue;
        const c = cost[i] + stepHours(map, x, y, nx, ny);
        if (c < cost[j]) {
          cost[j] = c;
          parent[j] = i;
          open.push(j, c + heuristic(nx, ny));
        }
      }
    }
  }

  if (cost[goal] === Infinity) return null;
  const tiles: [number, number][] = [];
  for (let i = goal; i !== -1; i = parent[i]) tiles.push([i % map.width, (i / map.width) | 0]);
  tiles.reverse();
  // Soma em precisão dupla (o custo da busca é Float32).
  let hours = 0;
  for (let k = 0; k < tiles.length - 1; k++) hours += stepHours(map, tiles[k][0], tiles[k][1], tiles[k + 1][0], tiles[k + 1][1]);
  return { tiles, hours };
}
