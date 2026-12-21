import Phaser from 'phaser';
import { ICON_FILES, iconKey, iconPath } from '../world/settlementIcons';

/** Caminhadas para leste: chave da animação e pasta dos quadros em public/sprites. */
const WALKS = [
  { key: 'caravaneiro-andando-leste', dir: 'sprites/caravaneiro/andando-leste', frames: 8 },
  { key: 'camelo-andando-leste', dir: 'sprites/camelo/andando-leste', frames: 8 },
];

/** Primeira cena: carrega os sprites e cria as animações antes do menu. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    // Os arquivos ficam em public/sprites e são servidos na raiz do site.
    for (const walk of WALKS) {
      for (let i = 0; i < walk.frames; i++) {
        const n = String(i).padStart(3, '0');
        this.load.image(`${walk.key}-${i}`, `${walk.dir}/frame_${n}.png`);
      }
    }
    for (const type of ICON_FILES) this.load.image(iconKey(type), iconPath(type));
  }

  create(): void {
    for (const walk of WALKS) {
      this.anims.create({
        key: walk.key,
        frames: Array.from({ length: walk.frames }, (_, i) => ({ key: `${walk.key}-${i}` })),
        frameRate: 8,
        repeat: -1,
      });
    }
    this.scene.start('MainMenu');
  }
}
