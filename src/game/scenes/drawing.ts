import type Phaser from 'phaser';
import { SHADOW_COLOR, SHADOW_INNER_ALPHA, SHADOW_OUTER_ALPHA, ellipseSpans, innerSpans } from '../shadow';

/**
 * Cria (uma vez) a textura da sombra de contato em pixel art, de `w` por `h` pixels do sprite.
 * Devolve a chave da textura.
 */
export function pixelShadowTexture(scene: Phaser.Scene, w: number, h: number): string {
  const key = `sombra-${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(SHADOW_COLOR, SHADOW_OUTER_ALPHA);
  for (const r of ellipseSpans(w, h)) g.fillRect(r.x, r.y, r.w, 1);
  g.fillStyle(SHADOW_COLOR, SHADOW_INNER_ALPHA);
  for (const r of innerSpans(w, h)) g.fillRect(r.x, r.y, r.w, 1);
  g.generateTexture(key, w, h);
  g.destroy();
  return key;
}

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
