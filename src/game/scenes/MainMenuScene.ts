import Phaser from 'phaser';
import { gameEvents } from '../events';
import { paintBackdrop } from './menuBackdrop';

/** Velocidade da caravana em pixels do sprite por segundo (combina com o passo da animação). */
const CARAVAN_SPEED = 18;
/** Distância entre os camelos, em pixels do sprite. */
const CAMEL_SPACING = 104;

/**
 * Qual cenário o menu usa: a imagem feita no PixelLab ou o pintado por código
 * (menuBackdrop). Os dois ficam no projeto para comparar.
 */
const MENU_ART: 'pixellab' | 'codigo' = 'pixellab';
/** Tamanho da imagem do PixelLab, em pixels da arte. */
const ART_W = 400;
const ART_H = 240;

/**
 * Passos: em que quadro da caminhada um pé toca o chão, e onde (em pixels do sprite,
 * a partir do centro). Medido nos próprios quadros (linha do chão).
 */
const STEPS: Record<string, Record<number, number[]>> = {
  'caravaneiro-andando-leste': { 3: [-4], 7: [2] },
  'camelo-andando-leste': { 0: [-2], 4: [-15], 5: [28] },
};
/** Tamanho da pegada em pixels da arte: [largura, altura]. */
const PRINT: Record<string, [number, number]> = {
  'caravaneiro-andando-leste': [5, 2],
  'camelo-andando-leste': [9, 3],
};
const PRINT_LIFE_MS = 20000;

interface Grain {
  dot: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  life: number;
}

/**
 * Fundo animado do menu inicial: céu de fim de tarde, dunas e uma caravana
 * atravessando as dunas. Os botões ficam no React, por cima do canvas.
 */
export class MainMenuScene extends Phaser.Scene {
  /** Céu, sol, ruínas e dunas de trás, pintados em pixel art (ver menuBackdrop). */
  private back!: Phaser.GameObjects.Image;
  /** Dunas do meio pintadas por código, sobre a arte do PixelLab. */
  private middle!: Phaser.GameObjects.Image;
  /** Dunas da frente, por cima da caravana. */
  private front!: Phaser.GameObjects.Image;
  private caravan!: Phaser.GameObjects.Container;
  private dust: Phaser.GameObjects.Arc[] = [];
  /** Pegadas na areia: ficam onde foram feitas e somem aos poucos. */
  private marks!: Phaser.GameObjects.Layer;
  /** Grãos de areia levantados a cada passo. */
  private grains: Grain[] = [];
  /** Quem deixa pegadas, e a última pose vista de cada um. */
  private walkers: { sprite: Phaser.GameObjects.Sprite; anim: string; last: string }[] = [];
  /** Silhuetas projetadas no chão, cada uma copiando o quadro do seu dono. */
  /** Sombras projetadas, num grupo à parte para ficarem por baixo das pegadas. */
  private shadows!: Phaser.GameObjects.Container;
  private casts: { cast: Phaser.GameObjects.Sprite; owner: Phaser.GameObjects.Sprite }[] = [];

  constructor() {
    super('MainMenu');
  }

  create(): void {
    for (const key of ['menu-fundo', 'menu-meio', 'menu-frente']) {
      if (!this.textures.exists(key)) this.textures.createCanvas(key, 1, 1);
    }
    this.back = this.add.image(0, 0, 'menu-fundo').setOrigin(0, 0);
    this.middle = this.add.image(0, 0, 'menu-meio').setOrigin(0, 0).setVisible(false);
    this.shadows = this.add.container(0, 0);
    this.marks = this.add.layer();
    // A caravana passa entre as dunas do meio e as da frente, abaixo dos botões.
    this.caravan = this.buildCaravan();
    this.front = this.add.image(0, 0, 'menu-frente').setOrigin(0, 0);

    for (let i = 0; i < 40; i++) {
      const p = this.add.circle(0, 0, Phaser.Math.Between(1, 2), 0xffe2b0, Phaser.Math.FloatBetween(0.2, 0.6));
      this.dust.push(p);
    }

    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
    });

    gameEvents.emit('ready');
  }

  update(_time: number, delta: number): void {
    const { width, height } = this.scale;
    const dt = delta / 1000;

    this.shadows.setPosition(this.caravan.x, this.caravan.y).setScale(this.caravan.scaleX);
    for (const { cast, owner } of this.casts) {
      if (cast.texture !== owner.texture) cast.setTexture(owner.texture.key, owner.frame.name);
      else if (cast.frame !== owner.frame) cast.setFrame(owner.frame.name);
    }

    const scale = this.caravan.scaleX;
    this.caravan.x += CARAVAN_SPEED * scale * dt;
    // Recomeça pela esquerda quando o último camelo sai da tela.
    if (this.caravan.x - 3 * CAMEL_SPACING * scale > width) {
      this.caravan.x = -80 * scale;
    }

    this.checkSteps();
    for (let i = this.grains.length - 1; i >= 0; i--) {
      const g = this.grains[i];
      g.life -= dt;
      g.vy += 260 * scale * dt; // gravidade
      g.dot.x += g.vx * dt;
      g.dot.y += g.vy * dt;
      g.dot.setAlpha(Math.max(0, Math.min(1, g.life / 0.25)));
      if (g.life <= 0 || g.dot.y > this.caravan.y + 2 * scale) {
        g.dot.destroy();
        this.grains.splice(i, 1);
      }
    }

    for (const p of this.dust) {
      p.x += 30 * dt;
      p.y += Math.sin((p.x + p.y) / 40) * 6 * dt;
      if (p.x > width + 5) {
        p.x = -5;
        p.y = Phaser.Math.Between(height * 0.45, height);
      }
    }
  }

  private buildCaravan(): Phaser.GameObjects.Container {
    const container = this.add.container(0, 0);
    // O sol está à direita, perto do horizonte: a sombra cai para a esquerda, comprida e achatada.
    const cast = (owner: Phaser.GameObjects.Sprite) => {
      const c = this.add
        .sprite(owner.x - 10, -9, owner.texture.key)
        .setOrigin(owner.originX, owner.originY)
        // Espelhada para baixo e achatada: a silhueta deitada no chão.
        .setScale(1.25, -0.28)
        .setTint(0x2a1a14)
        .setAlpha(0.8);
      // Bordas esfumaçadas: desfoque leve, só na sombra (o sprite continua nítido).
      c.enableFilters();
      c.filters?.internal.addBlur(1, 1.5, 1.5, 1);
      this.casts.push({ cast: c, owner });
      return c;
    };

    // Âncoras no ponto em que os pés tocam o chão em cada quadro.
    const walker = this.add.sprite(60, 0, 'caravaneiro-andando-leste-0').setOrigin(0.5, 73 / 88);
    walker.play('caravaneiro-andando-leste');
    this.leaveTracks(walker, 'caravaneiro-andando-leste');
    this.shadows.add(cast(walker));
    container.add(walker);

    for (let i = 0; i < 3; i++) {
      const x = -18 - i * CAMEL_SPACING;
      const camel = this.add.sprite(x, 0, 'camelo-andando-leste-0').setOrigin(0.5, 110 / 136);
      // Cada camelo começa num quadro diferente, para não andarem em sincronia.
      camel.play({ key: 'camelo-andando-leste', startFrame: (i * 3) % 8 });
      this.leaveTracks(camel, 'camelo-andando-leste');
      this.shadows.add(cast(camel));
      container.add(camel);
    }
    return container;
  }

  private layout(): void {
    const { width, height } = this.scale;

    // Pixel art só em escala inteira (1x, 2x ou 3x), para não deformar os pixels.
    const scale = Phaser.Math.Clamp(Math.floor(height / 360), 1, 3);
    if (MENU_ART === 'pixellab') {
      // Cenário do PixelLab ao fundo; por cima, dunas roxas por código atrás e na frente
      // da caravana, que dão a profundidade.
      this.placePixelLabArt(width, height);
      this.paintBackdrop(width, height, scale, true);
    } else this.paintBackdrop(width, height, scale);
    this.caravan.setScale(scale);
    // Na arte do PixelLab o chão escuro começa mais embaixo.
    this.caravan.y = Math.round(height * 0.85);
    if (this.caravan.x === 0) this.caravan.x = width * 0.35;

    for (const p of this.dust) {
      p.setPosition(Phaser.Math.Between(0, width), Phaser.Math.Between(height * 0.45, height));
    }
  }

  /** Pinta o cenário na resolução baixa (um pixel da arte = `scale` pixels da tela). */
  private paintBackdrop(width: number, height: number, scale: number, onlyDunes = false): void {
    const art = paintBackdrop(Math.ceil(width / scale), Math.ceil(height / scale), onlyDunes);
    const pairs: [string, Uint8ClampedArray, Phaser.GameObjects.Image][] = [
      [onlyDunes ? 'menu-meio' : 'menu-fundo', art.back, onlyDunes ? this.middle : this.back],
      ['menu-frente', art.front, this.front],
    ];
    for (const [key, pixels, image] of pairs) {
      const tex = this.textures.get(key) as Phaser.Textures.CanvasTexture;
      tex.setSize(art.width, art.height);
      const data = tex.context.createImageData(art.width, art.height);
      data.data.set(pixels);
      tex.context.putImageData(data, 0, 0);
      tex.refresh();
      image.setTexture(key).setScale(scale);
    }
  }

  /**
   * A imagem do PixelLab cobre a tela toda, presa embaixo e à direita (onde está o sol);
   * o que sobra à esquerda ou em cima fica cortado. A ampliação é a menor que cobre a tela,
   * mesmo não sendo inteira, para não cortar demais a imagem.
   */
  private placePixelLabArt(width: number, height: number): void {
    const zoom = Math.max(width / ART_W, height / ART_H);
    this.back
      .setTexture('menu-pixellab')
      .setScale(zoom)
      .setPosition(Math.round(width - ART_W * zoom), Math.round(height - ART_H * zoom));
    this.middle.setVisible(true);
  }

  /** A cada quadro em que um pé pisa, deixa uma pegada e levanta uns grãos de areia. */
  private leaveTracks(sprite: Phaser.GameObjects.Sprite, anim: string): void {
    this.walkers.push({ sprite, anim, last: '' });
  }

  /** Confere, quadro a quadro, quem trocou de pose e se a nova pose é um passo. */
  private checkSteps(): void {
    for (const w of this.walkers) {
      const key = w.sprite.texture.key;
      if (key === w.last) continue;
      w.last = key;
      const n = Number(key.slice(key.lastIndexOf('-') + 1));
      for (const off of STEPS[w.anim][n] ?? []) this.step(w.sprite, off, PRINT[w.anim]);
    }
  }

  private step(sprite: Phaser.GameObjects.Sprite, offset: number, [pw, ph]: [number, number]): void {
    const scale = this.caravan.scaleX;
    const x = Math.round(this.caravan.x + (sprite.x + offset) * scale);
    const y = Math.round(this.caravan.y + Phaser.Math.Between(0, 1) * scale);
    const purple = MENU_ART === 'pixellab';
    // Pegada: um rebaixo escuro com a borda de trás clara (a areia empurrada).
    const light = purple ? 0xe07a8e : 0xd08a5a;
    const dark = purple ? 0x14040f : 0x2e140c;
    // Pegada: um rebaixo escuro arredondado, com a areia empurrada formando um risco claro em cima.
    const rim = this.add.rectangle(x, y - scale, (pw - 1) * scale, scale, light, 0.75).setOrigin(0.5, 0);
    const hole = this.add.rectangle(x, y, pw * scale, (ph - 1) * scale || scale, dark, 0.75).setOrigin(0.5, 0);
    const lip = this.add.rectangle(x, y + Math.max(1, ph - 1) * scale, (pw - 2) * scale, scale, dark, 0.6).setOrigin(0.5, 0);
    this.marks.add([rim, hole, lip]);
    this.tweens.add({
      targets: [hole, rim, lip],
      alpha: 0,
      delay: PRINT_LIFE_MS * 0.4,
      duration: PRINT_LIFE_MS * 0.6,
      onComplete: () => {
        hole.destroy();
        rim.destroy();
        lip.destroy();
      },
    });

    // Grãos chutados para trás e para cima.
    const sand = purple ? [0xe07a8a, 0xb8405e, 0xf0a0a0] : [0xe0a070, 0xc9814a, 0xf2c48a];
    const count = Phaser.Math.Between(3, 6);
    for (let i = 0; i < count; i++) {
      const dot = this.add.rectangle(x, y, scale, scale, sand[i % sand.length]).setOrigin(0.5, 1);
      this.marks.add(dot);
      this.grains.push({
        dot,
        vx: Phaser.Math.FloatBetween(-55, -10) * scale,
        vy: Phaser.Math.FloatBetween(-70, -30) * scale,
        life: Phaser.Math.FloatBetween(0.35, 0.6),
      });
    }
  }
}
