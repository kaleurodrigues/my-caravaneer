import Phaser from 'phaser';

/** Quadros da caminhada do caravaneiro, vista de lado (leste). */
export const CARAVANEER_WALK_FRAMES = 8;

/** Primeira cena: carrega os sprites e cria as animações antes do menu. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    // Os arquivos ficam em public/sprites e são servidos na raiz do site.
    this.load.image('camelo-leste', 'sprites/camelo/leste.png');
    for (let i = 0; i < CARAVANEER_WALK_FRAMES; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`caravaneiro-andando-leste-${i}`, `sprites/caravaneiro/andando-leste/frame_${n}.png`);
    }
  }

  create(): void {
    this.anims.create({
      key: 'caravaneiro-andando-leste',
      frames: Array.from({ length: CARAVANEER_WALK_FRAMES }, (_, i) => ({ key: `caravaneiro-andando-leste-${i}` })),
      frameRate: 8,
      repeat: -1,
    });
    this.scene.start('MainMenu');
  }
}
