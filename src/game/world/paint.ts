import { hash2, valueNoise } from './noise';
import type { WorldMap } from './worldMap';

/** Pixels por casa no mapa desenhado (antes do zoom da câmera). */
export const TILE_PX = 8;
/** Casas por lado de cada bloco de areia desenhado sob demanda. */
export const CHUNK_TILES = 32;

/** Tons de areia do guia de estilo, do mais claro ao mais escuro. */
const SAND = [0xf2d29b, 0xe8c287, 0xe3b77a, 0xd9a86c, 0xc99558];

/**
 * Pinta um retângulo de casas num canvas, pixel a pixel, só com os tons de areia.
 * O deserto é todo igual para o jogo: manchas claras e escuras e ondulações de duna
 * são só enfeite. `pxPerTile` menor que TILE_PX gera a versão reduzida usada de longe;
 * o desenho é calculado em coordenadas de TILE_PX, então os blocos se encaixam sem emenda.
 */
export function paintArea(
  _map: WorldMap,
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

  for (let ly = 0; ly < h; ly++) {
    for (let lx = 0; lx < w; lx++) {
      // Pixel em coordenadas absolutas do mapa grande.
      const px = Math.floor((tx0 * pxPerTile + lx) * scale);
      const py = Math.floor((ty0 * pxPerTile + ly) * scale);

      // Manchas grandes de areia mais clara e mais escura.
      let v = 2 + (valueNoise(px / 260, py / 260, 9) - 0.5) * 2.2;
      v += (valueNoise(px / 40, py / 40, 10) - 0.5) * 0.9;
      // Ondulações de duna, só em algumas áreas.
      const dunes = valueNoise(px / 500, py / 500, 6);
      if (dunes > 0.55) {
        const ripple = Math.sin(px * 0.22 + py * 0.5 + valueNoise(px / 30, py / 30, 7) * 8);
        v += ripple * (dunes - 0.55) * 4;
      }
      v += (hash2(px, py, 5) - 0.5) * 0.7; // pontilhado leve

      const tone = SAND[Math.max(0, Math.min(SAND.length - 1, Math.round(v)))];
      const o = (ly * w + lx) * 4;
      data[o] = (tone >> 16) & 255;
      data[o + 1] = (tone >> 8) & 255;
      data[o + 2] = tone & 255;
      data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
