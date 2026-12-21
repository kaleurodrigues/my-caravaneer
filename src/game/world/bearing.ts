/** Rumos da rosa dos ventos, de 45 em 45 graus a partir do norte. */
const POINTS = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'] as const;

/**
 * Ângulo de navegação de (x0, y0) até (x1, y1), em graus inteiros de 0 a 359:
 * 0 é o norte (para cima no mapa) e cresce no sentido horário (90 é o leste).
 */
export function bearing(x0: number, y0: number, x1: number, y1: number): number {
  const deg = (Math.atan2(x1 - x0, y0 - y1) * 180) / Math.PI;
  return Math.round((deg + 360) % 360) % 360;
}

/** Rumo mais próximo do ângulo: N, NE, L, SE, S, SO, O ou NO. */
export function compassPoint(deg: number): (typeof POINTS)[number] {
  return POINTS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}
