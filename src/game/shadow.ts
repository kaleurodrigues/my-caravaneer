/**
 * Sombra de contato em pixel art: uma elipse desenhada linha por linha em pixels inteiros,
 * com uma borda mais clara e o miolo mais escuro. Sem nada de Phaser, para servir também
 * ao canvas da criação de personagem.
 */

export const SHADOW_COLOR = 0x2a1a14;
export const SHADOW_OUTER_ALPHA = 0.22;
export const SHADOW_INNER_ALPHA = 0.3;

export interface Span {
  y: number;
  x: number;
  w: number;
}

/** Linhas de uma elipse de `w` por `h` pixels, centrada na caixa (0..w, 0..h). */
export function ellipseSpans(w: number, h: number): Span[] {
  const spans: Span[] = [];
  const rx = w / 2;
  const ry = h / 2;
  for (let y = 0; y < h; y++) {
    const dy = (y + 0.5 - ry) / ry;
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - dy * dy)));
    if (half > 0) spans.push({ y, x: Math.round(rx) - half, w: half * 2 });
  }
  return spans;
}

/** Elipse menor no centro (o miolo escuro), com a mesma origem da externa. */
export function innerSpans(w: number, h: number): Span[] {
  const iw = Math.max(2, Math.round(w * 0.62));
  const ih = Math.max(1, Math.round(h * 0.6));
  const ox = Math.round((w - iw) / 2);
  const oy = Math.round((h - ih) / 2);
  return ellipseSpans(iw, ih).map((s) => ({ y: s.y + oy, x: s.x + ox, w: s.w }));
}
