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

/** Silhueta genérica de um animal de carga com fardos. Placeholder até termos sprites. */
export function drawPackAnimal(g: Phaser.GameObjects.Graphics, color: number): void {
  g.fillStyle(color, 1);
  g.fillEllipse(0, -22, 36, 16); // corpo
  g.fillRect(-14, -18, 4, 18); // pernas
  g.fillRect(-6, -18, 4, 18);
  g.fillRect(6, -18, 4, 18);
  g.fillRect(12, -18, 4, 18);
  g.fillRect(16, -38, 5, 18); // pescoço
  g.fillEllipse(22, -38, 12, 7); // cabeça
  g.fillRect(-12, -36, 20, 8); // fardos
  g.fillRect(-8, -42, 12, 6);
}

/** Silhueta de uma pessoa a pé, guiando a caravana. */
export function drawWalker(g: Phaser.GameObjects.Graphics, color: number): void {
  g.fillStyle(color, 1);
  g.fillCircle(0, -30, 4);
  g.fillTriangle(-6, -2, 6, -2, 0, -26); // manto
  g.fillRect(4, -30, 2, 30); // cajado
}
