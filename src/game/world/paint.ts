import { hash2, valueNoise } from './noise';
import { TERRAINS, Terrain } from './terrain';
import { idx, type WorldMap } from './worldMap';

/** Pixels por casa no mapa desenhado (antes do zoom da câmera). */
export const TILE_PX = 8;
/** Casas por lado de cada bloco de terreno desenhado sob demanda. */
export const CHUNK_TILES = 32;

/**
 * Pinta um retângulo de casas num canvas, pixel a pixel, só com os tons da paleta.
 * `pxPerTile` menor que TILE_PX gera a versão reduzida usada de longe; o desenho
 * é calculado em coordenadas de TILE_PX, então os blocos se encaixam sem emenda.
 * Bordas entre terrenos são irregulares e o relevo é sombreado com luz de cima à esquerda.
 */
export function paintArea(
  map: WorldMap,
  tx0: number,
  ty0: number,
  tilesW: number,
  tilesH: number,
  pxPerTile = TILE_PX,
): HTMLCanvasElement {
  const w = tilesW * pxPerTile;
  const h = tilesH * pxPerTile;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const scale = TILE_PX / pxPerTile;
  const maxX = map.width - 1;
  const maxY = map.height - 1;
  const elev = (x: number, y: number) =>
    map.elevation[idx(Math.min(maxX, Math.max(0, x)), Math.min(maxY, Math.max(0, y)))];

  for (let ly = 0; ly < h; ly++) {
    for (let lx = 0; lx < w; lx++) {
      // Pixel em coordenadas absolutas do mapa grande.
      const px = Math.floor((tx0 * pxPerTile + lx) * scale);
      const py = Math.floor((ty0 * pxPerTile + ly) * scale);
      // Amostra o terreno num ponto deslocado: as fronteiras ficam recortadas.
      const jx = (valueNoise(px / 5, py / 5, 3) - 0.5) * 7;
      const jy = (valueNoise(px / 5, py / 5, 4) - 0.5) * 7;
      const tx = Math.min(maxX, Math.max(0, Math.floor((px + jx) / TILE_PX)));
      const ty = Math.min(maxY, Math.max(0, Math.floor((py + jy) / TILE_PX)));
      const terrain = map.terrain[idx(tx, ty)] as Terrain;
      const tones = TERRAINS[terrain].tones;

      // Sombreado: diferença de altitude na diagonal da luz.
      const shade = (elev(tx + 1, ty + 1) - elev(tx - 1, ty - 1)) * 30;
      let v = 1.4 + shade;
      v += (valueNoise(px / 7, py / 7, 9) - 0.5) * 1.1;
      v += (hash2(px, py, 5) - 0.5) * 0.8; // pontilhado leve

      switch (terrain) {
        case Terrain.Dunas:
          v += Math.sin(px * 0.28 + py * 0.55 + valueNoise(px / 20, py / 20, 6) * 9) * 0.9;
          break;
        case Terrain.Montanha:
        case Terrain.Serra:
          v += (valueNoise(px / 3, py / 3, 8) - 0.5) * 1.2;
          break;
        case Terrain.Lago:
          v = 1.5 + Math.sin(px * 0.5 + py * 0.15) * 0.6 + (hash2(px, py, 12) - 0.5);
          break;
        case Terrain.Cerrado:
        case Terrain.Oasis:
          // Tufos de vegetação espalhados.
          v = hash2(px >> 1, py >> 1, 14) > 0.8 ? 2.6 + hash2(px, py, 15) : 0.6 + (hash2(px, py, 16) - 0.5);
          break;
        case Terrain.Salina:
          // Rachaduras do sal.
          if (Math.abs(valueNoise(px / 6, py / 6, 18) - 0.5) < 0.03) v = 3;
          break;
        case Terrain.Ruinas:
          v = hash2(px >> 2, py >> 2, 20) > 0.55 ? 1.5 + (hash2(px, py, 21) - 0.3) * 2 : 0.4;
          break;
      }
      const tone = tones[Math.max(0, Math.min(tones.length - 1, Math.round(v)))];

      const o = (ly * w + lx) * 4;
      data[o] = (tone >> 16) & 255;
      data[o + 1] = (tone >> 8) & 255;
      data[o + 2] = tone & 255;
      data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Estradas: trilha de terra batida.
  if (pxPerTile >= 4) {
    const dot = Math.max(1, pxPerTile / 2);
    ctx.fillStyle = '#8a5a3a';
    for (let ty = ty0; ty < ty0 + tilesH; ty++) {
      for (let tx = tx0; tx < tx0 + tilesW; tx++) {
        if (!map.road[idx(tx, ty)]) continue;
        const ox = (tx - tx0) * pxPerTile;
        const oy = (ty - ty0) * pxPerTile;
        ctx.fillRect(ox + (pxPerTile - dot) / 2, oy + (pxPerTile - dot) / 2, dot, dot);
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
          if (map.road[idx(tx + dx, ty + dy)]) {
            ctx.fillRect(ox + pxPerTile / 2 + (dx * pxPerTile) / 2 - 1, oy + pxPerTile / 2 + (dy * pxPerTile) / 2 - 1, 2, 2);
          }
        }
      }
    }
  }
  return canvas;
}
