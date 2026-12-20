import type Phaser from 'phaser';

/** Desenha uma faixa de dunas como uma soma de ondas, do topo `baseY` até o fim da tela. */
export function drawDunes(
  g: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
  baseY: number,
  amplitude: number,
  color: number,
  seed: number,
): void {
  g.fillStyle(color, 1);
  g.beginPath();
  g.moveTo(0, height);
  for (let x = 0; x <= width; x += 8) {
    const t = x / width;
    const y =
      baseY +
      Math.sin(t * Math.PI * 2 * 1.3 + seed) * amplitude +
      Math.sin(t * Math.PI * 2 * 3.1 + seed * 2) * amplitude * 0.35;
    g.lineTo(x, y);
  }
  g.lineTo(width, height);
  g.closePath();
  g.fillPath();
}
