import { hash2, valueNoise } from '../world/noise';

/** Os tons de areia do mapa-múndi, do mais claro ao mais escuro, e a terra pisada. */
const SAND = [0xf2d29b, 0xe8c287, 0xe3b77a, 0xd9a86c, 0xc99558, 0xb98549];

/**
 * Areia do acampamento, com (0, 0) da arte no meio do canvas. As ondulações seguem o eixo
 * das casas isométricas, e o meio do acampamento é mais escuro, pisado.
 */
export function paintCampGround(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const ox = Math.floor(w / 2);
  const oy = Math.floor(h / 2);
  for (let ly = 0; ly < h; ly++) {
    for (let lx = 0; lx < w; lx++) {
      const px = lx - ox;
      const py = ly - oy;
      // Posição no chão (em pixels ao longo dos eixos das casas), para tudo deitar na perspectiva.
      const gx = px / 2 + py;
      const gy = py - px / 2;
      let v = 1.9 + (valueNoise(gx / 120, gy / 120, 21) - 0.5) * 2;
      v += (valueNoise(gx / 22, gy / 22, 22) - 0.5) * 0.8;
      const trodden = 1 - Math.hypot(px / 270, py / 135) + (valueNoise(gx / 30, gy / 30, 23) - 0.5) * 0.5;
      if (trodden > 0) v += Math.min(1, trodden * 2.5) * 1.1;
      else v += Math.sin(gx * 0.32 + valueNoise(gx / 40, gy / 40, 24) * 7) * Math.min(0.6, -trodden);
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
