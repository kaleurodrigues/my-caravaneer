import type { Trodden } from './layout';
import { hash2, valueNoise } from '../world/noise';

/** Os tons de areia do mapa-múndi, do mais claro ao mais escuro, e a terra pisada. */
const SAND = [0xf2d29b, 0xe8c287, 0xe3b77a, 0xd9a86c, 0xc99558, 0xb98549];

/** Meia largura de um caminho, em pixels da arte. */
const PATH_HALF = 30;

/** Quanto o chão é pisado num ponto: positivo dentro dos setores e caminhos, negativo longe. */
function wear({ areas, paths }: Trodden, x: number, y: number): number {
  let best = -1;
  for (const a of areas) best = Math.max(best, 1 - Math.hypot((x - a.x) / a.rx, (y - a.y) / a.ry));
  for (const { from, to } of paths) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const t = Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy)));
    // Na perspectiva, a altura vale o dobro.
    const d = Math.hypot(x - from.x - dx * t, (y - from.y - dy * t) * 2);
    best = Math.max(best, Math.min(0.5, 0.7 - (d / PATH_HALF) * 0.7));
  }
  return best;
}

/**
 * Um bloco da areia do acampamento, a partir do pixel (x0, y0) da arte; blocos vizinhos se
 * encaixam sem emenda. As ondulações seguem o eixo das casas isométricas, e os setores
 * do acampamento e os caminhos entre eles são mais escuros, pisados.
 */
export function paintCampGround(x0: number, y0: number, w: number, h: number, trodden: Trodden): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  for (let ly = 0; ly < h; ly++) {
    for (let lx = 0; lx < w; lx++) {
      const px = x0 + lx;
      const py = y0 + ly;
      // Posição no chão (em pixels ao longo dos eixos das casas), para tudo deitar na perspectiva.
      const gx = px / 2 + py;
      const gy = py - px / 2;
      let v = 1.9 + (valueNoise(gx / 120, gy / 120, 21) - 0.5) * 2;
      v += (valueNoise(gx / 22, gy / 22, 22) - 0.5) * 0.8;
      const worn = wear(trodden, px, py) + (valueNoise(gx / 30, gy / 30, 23) - 0.5) * 0.5;
      if (worn > 0) v += Math.min(1, worn * 2.5) * 1.1;
      else v += Math.sin(gx * 0.32 + valueNoise(gx / 40, gy / 40, 24) * 7) * Math.min(0.6, -worn);
      v += (hash2(px, py, 25) - 0.5) * 0.6;
      const tone = SAND[Math.max(0, Math.min(SAND.length - 1, Math.round(v)))];
      const o = (ly * w + lx) * 4;
      img.data[o] = (tone >> 16) & 255;
      img.data[o + 1] = (tone >> 8) & 255;
      img.data[o + 2] = tone & 255;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
