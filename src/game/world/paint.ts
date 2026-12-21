import { hash2, valueNoise } from './noise';
import { TERRAINS, Terrain } from './terrain';
import { idx, type WorldMap } from './worldMap';

/** Pixels por casa no mapa desenhado (antes do zoom da câmera). */
export const TILE_PX = 8;

/**
 * Pinta o terreno inteiro num canvas, pixel a pixel, só com os tons da paleta.
 * Bordas entre terrenos são irregulares e o relevo é sombreado com luz de cima à esquerda.
 */
export function paintTerrain(map: WorldMap): HTMLCanvasElement {
  const w = map.width * TILE_PX;
  const h = map.height * TILE_PX;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const elev = (x: number, y: number) =>
    map.elevation[idx(Math.min(map.width - 1, Math.max(0, x)), Math.min(map.height - 1, Math.max(0, y)))];

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      // Amostra o terreno num ponto deslocado: as fronteiras ficam recortadas.
      const jx = (valueNoise(px / 5, py / 5, 3) - 0.5) * 7;
      const jy = (valueNoise(px / 5, py / 5, 4) - 0.5) * 7;
      const tx = Math.min(map.width - 1, Math.max(0, Math.floor((px + jx) / TILE_PX)));
      const ty = Math.min(map.height - 1, Math.max(0, Math.floor((py + jy) / TILE_PX)));
      const terrain = map.terrain[idx(tx, ty)] as Terrain;
      const tones = TERRAINS[terrain].tones;

      // Sombreado: diferença de altitude na diagonal da luz.
      const shade = (elev(tx + 1, ty + 1) - elev(tx - 1, ty - 1)) * 18;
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

      const o = (py * w + px) * 4;
      data[o] = (tone >> 16) & 255;
      data[o + 1] = (tone >> 8) & 255;
      data[o + 2] = tone & 255;
      data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Estradas: trilha de terra batida com marcas de roda.
  ctx.fillStyle = '#8a5a3a';
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      if (!map.road[idx(tx, ty)]) continue;
      ctx.fillRect(tx * TILE_PX + 2, ty * TILE_PX + 2, 4, 4);
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
        if (map.road[idx(tx + dx, ty + dy)]) {
          ctx.fillRect(tx * TILE_PX + 3 + dx * 4, ty * TILE_PX + 3 + dy * 4, 2, 2);
        }
      }
    }
  }
  return canvas;
}
