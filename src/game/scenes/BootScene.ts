import Phaser from 'phaser';
import { CAMP_ART } from '../camp/layout';
import { TRANSPORT_SHEETS, transportKey } from '../items/transportSprites';
import { TRANSPORT_IDS } from '../items/transports';
import { TOWN_ART } from '../town/layout';
import { PLACE_IDS } from '../world/shops';
import { iconFiles } from '../world/settlementIcons';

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
    for (const id of TRANSPORT_IDS) {
      const { width, height } = TRANSPORT_SHEETS[id];
      this.load.spritesheet(transportKey(id), `sprites/transportes/${id}.png`, { frameWidth: width, frameHeight: height });
    }
    for (const { key, path } of iconFiles()) this.load.image(key, path);
    // Objetos do acampamento e as sombras deles (tools/09_acampamento.py e 27_acampamento_pixellab.py).
    this.load.json('camp-manifest', 'sprites/acampamento/manifest.json');
    // Construções das localidades (tools/13_cidades.py).
    this.load.json('town-manifest', 'sprites/cidades/manifest.json');
    for (const [dir, arts] of [['acampamento', CAMP_ART], ['cidades', TOWN_ART]] as const) {
      for (const art of arts) {
        this.load.image(`iso-${art}`, `sprites/${dir}/${art}.png`);
        this.load.image(`iso-${art}-sombra`, `sprites/${dir}/${art}-sombra.png`);
      }
    }
    for (const id of PLACE_IDS) this.load.image(`pino-${id}`, `sprites/cidades/pino-${id}.png`);
    this.load.spritesheet('camp-chama', 'sprites/acampamento/chama.png', { frameWidth: 24, frameHeight: 34 });
    // Cenário do menu feito no PixelLab (céu, sol, ruínas e dunas numa imagem só).
    this.load.image('menu-pixellab', 'sprites/menu/fundo.png');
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
