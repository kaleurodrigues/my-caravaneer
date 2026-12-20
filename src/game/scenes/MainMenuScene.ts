import Phaser from 'phaser';
import { gameEvents } from '../events';
import { drawDunes, drawPackAnimal, drawWalker } from './drawing';

const SILHOUETTE = 0x2a1a14;

/**
 * Fundo animado do menu inicial: céu de fim de tarde, dunas e uma caravana
 * atravessando o horizonte. Os botões ficam no React, por cima do canvas.
 */
export class MainMenuScene extends Phaser.Scene {
  private sky!: Phaser.GameObjects.Graphics;
  private farDunes!: Phaser.GameObjects.Graphics;
  private nearDunes!: Phaser.GameObjects.Graphics;
  private sun!: Phaser.GameObjects.Arc;
  private caravan!: Phaser.GameObjects.Container;
  private dust: Phaser.GameObjects.Arc[] = [];

  constructor() {
    super('MainMenu');
  }

  create(): void {
    this.sky = this.add.graphics();
    this.sun = this.add.circle(0, 0, 60, 0xffd27a, 0.95);
    this.farDunes = this.add.graphics();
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

    this.caravan.x += 22 * dt;
    if (this.caravan.x > width + 200) this.caravan.x = -260;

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
    const walker = this.add.graphics();
    drawWalker(walker, SILHOUETTE);
    walker.x = 120;
    container.add(walker);

    for (let i = 0; i < 3; i++) {
      const animal = this.add.graphics();
      drawPackAnimal(animal, SILHOUETTE);
      animal.x = 70 - i * 55;
      container.add(animal);
      // Leve balanço do passo.
      this.tweens.add({
        targets: animal,
        y: -2,
        duration: 450,
        yoyo: true,
        repeat: -1,
        delay: i * 150,
        ease: 'Sine.easeInOut',
      });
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

    this.caravan.y = horizon + 4;
    if (this.caravan.x === 0) this.caravan.x = width * 0.15;
    const scale = Phaser.Math.Clamp(height / 720, 0.6, 1.6);
    this.caravan.setScale(scale);

    this.nearDunes.clear();
    drawDunes(this.nearDunes, width, height, height * 0.78, height * 0.04, 0x8a4128, 0.4);
    drawDunes(this.nearDunes, width, height, height * 0.9, height * 0.03, 0x5e2a1c, 2.9);

    for (const p of this.dust) {
      p.setPosition(Phaser.Math.Between(0, width), Phaser.Math.Between(height * 0.45, height));
    }
  }
}
