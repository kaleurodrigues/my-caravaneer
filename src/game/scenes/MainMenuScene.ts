import Phaser from 'phaser';
import { gameEvents } from '../events';
import { drawDunes, pixelShadowTexture } from './drawing';

/** Velocidade da caravana em pixels do sprite por segundo (combina com o passo da animação). */
const CARAVAN_SPEED = 18;
/** Distância entre os camelos, em pixels do sprite. */
const CAMEL_SPACING = 104;

/**
 * Fundo animado do menu inicial: céu de fim de tarde, dunas e uma caravana
 * atravessando as dunas. Os botões ficam no React, por cima do canvas.
 */
export class MainMenuScene extends Phaser.Scene {
  private sky!: Phaser.GameObjects.Graphics;
  private farDunes!: Phaser.GameObjects.Graphics;
  private midDunes!: Phaser.GameObjects.Graphics;
  private nearDunes!: Phaser.GameObjects.Graphics;
  private sun!: Phaser.GameObjects.Arc;
  private caravan!: Phaser.GameObjects.Container;
  private dust: Phaser.GameObjects.Arc[] = [];
  /** Silhuetas projetadas no chão, cada uma copiando o quadro do seu dono. */
  private casts: { cast: Phaser.GameObjects.Sprite; owner: Phaser.GameObjects.Sprite }[] = [];

  constructor() {
    super('MainMenu');
  }

  create(): void {
    this.sky = this.add.graphics();
    this.sun = this.add.circle(0, 0, 60, 0xffd27a, 0.95);
    this.farDunes = this.add.graphics();
    this.midDunes = this.add.graphics();
    // A caravana passa entre as dunas do meio e as da frente, abaixo dos botões.
    this.caravan = this.buildCaravan();
    this.nearDunes = this.add.graphics();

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
    const contact = (x: number, w: number, h: number) =>
      this.add.image(x - 3, 0, pixelShadowTexture(this, w, h)).setOrigin(0.5, 0.5);
    const cast = (owner: Phaser.GameObjects.Sprite) => {
      const c = this.add
        .sprite(owner.x - 12, 1, owner.texture.key)
        .setOrigin(owner.originX, owner.originY)
        // Espelhada para baixo e achatada: a silhueta deitada no chão.
        .setScale(1.25, -0.28)
        .setTint(0x2a1a14)
        .setAlpha(0.42);
      this.casts.push({ cast: c, owner });
      return c;
    };

    // Âncoras no ponto em que os pés tocam o chão em cada quadro.
    const walker = this.add.sprite(60, 0, 'caravaneiro-andando-leste-0').setOrigin(0.5, 73 / 88);
    walker.play('caravaneiro-andando-leste');
    container.add([cast(walker), contact(60, 24, 6), walker]);

    for (let i = 0; i < 3; i++) {
      const x = -18 - i * CAMEL_SPACING;
      const camel = this.add.sprite(x, 0, 'camelo-andando-leste-0').setOrigin(0.5, 110 / 136);
      // Cada camelo começa num quadro diferente, para não andarem em sincronia.
      camel.play({ key: 'camelo-andando-leste', startFrame: (i * 3) % 8 });
      container.add([cast(camel), contact(x, 64, 10), camel]);
    }
    return container;
  }

  private layout(): void {
    const { width, height } = this.scale;

    this.sky.clear();
    this.sky.fillGradientStyle(0x3b1d4a, 0x3b1d4a, 0xf2914a, 0xf2914a, 1);
    this.sky.fillRect(0, 0, width, height * 0.7);
    this.sky.fillStyle(0xf2914a, 1);
    this.sky.fillRect(0, height * 0.7, width, height * 0.3);

    this.sun.setPosition(width * 0.72, height * 0.5);
    this.sun.setRadius(Math.max(40, Math.min(width, height) * 0.09));

    const horizon = height * 0.62;
    this.farDunes.clear();
    drawDunes(this.farDunes, width, height, horizon, height * 0.03, 0xb8643a, 1.7);

    // Pixel art só em escala inteira (1x, 2x ou 3x), para não deformar os pixels.
    const scale = Phaser.Math.Clamp(Math.floor(height / 360), 1, 3);
    this.caravan.setScale(scale);
    this.caravan.y = Math.round(height * 0.85);
    if (this.caravan.x === 0) this.caravan.x = width * 0.35;

    this.midDunes.clear();
    drawDunes(this.midDunes, width, height, height * 0.78, height * 0.04, 0x8a4128, 0.4);
    this.nearDunes.clear();
    drawDunes(this.nearDunes, width, height, height * 0.9, height * 0.03, 0x5e2a1c, 2.9);

    for (const p of this.dust) {
      p.setPosition(Phaser.Math.Between(0, width), Phaser.Math.Between(height * 0.45, height));
    }
  }
}
