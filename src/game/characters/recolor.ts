/**
 * Troca de cor de camadas de sprite sem gerar arte nova.
 *
 * Cada camada (pele, cabelo, roupa) é desenhada numa cor de referência. Para pintar
 * de outra cor, o matiz vira o da cor escolhida e o claro/escuro de cada pixel é
 * mantido em relação ao tom médio da camada, então sombras e contornos continuam no lugar.
 * Funções puras sobre os bytes RGBA, para poderem ser testadas sem navegador.
 */

export interface Hsl {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
}

export type PixelFilter = (hsl: Hsl) => boolean;

export function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function rgbToHsl(r: number, g: number, b: number): Hsl {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
}

export function hslToRgb({ h, s, l }: Hsl): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const hk = h / 360;
  return [hue(hk + 1 / 3), hue(hk), hue(hk - 1 / 3)].map((v) => Math.round(v * 255)) as [number, number, number];
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Tom médio (saturação e luminosidade) dos pixels visíveis que passam no filtro. */
export function measure(data: Uint8ClampedArray, filter?: PixelFilter): { s: number; l: number } {
  let s = 0;
  let l = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    if (filter && !filter(hsl)) continue;
    s += hsl.s;
    l += hsl.l;
    n++;
  }
  return n ? { s: s / n, l: l / n } : { s: 0, l: 0.5 };
}

/**
 * Mapeia a luminosidade de forma que 0 continua 0, 1 continua 1 e o tom médio
 * da camada (ref) vira o tom da cor escolhida (target).
 */
export function mapLightness(l: number, ref: number, target: number): number {
  if (ref <= 0 || ref >= 1) return l;
  return l <= ref ? (l / ref) * target : target + ((l - ref) / (1 - ref)) * (1 - target);
}

/** Pinta, no lugar, os pixels visíveis (e que passam no filtro) com a cor `hex`. */
export function recolor(data: Uint8ClampedArray, hex: string, filter?: PixelFilter): void {
  const ref = measure(data, filter);
  const target = rgbToHsl(...hexToRgb(hex));
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    if (filter && !filter(hsl)) continue;
    const s = ref.s > 0.01 ? clamp01((target.s * hsl.s) / ref.s) : target.s;
    const [r, g, b] = hslToRgb({ h: target.h, s, l: clamp01(mapLightness(hsl.l, ref.l, target.l)) });
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}

/** Pele no corpo base: tons alaranjados com alguma saturação (deixa a roupa de baixo branca de fora). */
export const isSkin: PixelFilter = ({ h, s }) => (h <= 50 || h >= 345) && s > 0.18;
