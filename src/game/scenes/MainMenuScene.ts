import Phaser from 'phaser';
import { gameEvents } from '../events';
import { paintBackdrop, trailY } from './menuBackdrop';

/**
 * Velocidade da caravana em pixels do sprite por segundo. Cada animação roda no ritmo
 * do próprio passo, para o pé apoiado ficar parado na areia em vez de escorregar:
 * o pé do camelo recua ~9 pixels por quadro e o do caravaneiro ~4,5 (medido nos quadros).
 */
const CARAVAN_SPEED = 30;
const STRIDE: Record<string, number> = {
  'caravaneiro-andando-leste': 4.5,
  'camelo-andando-leste': 9,
};
/**
 * Em alguns quadros a arte deixa todos os pés no ar (o corpo sobe); aqui o quanto descer o
 * sprite, em pixels da arte, para o pé mais baixo sempre encostar na areia. Medido nos quadros.
 */
const DROP: Record<string, Record<number, number>> = {
  'caravaneiro-andando-leste': { 6: 1 },
  'camelo-andando-leste': { 1: 5, 2: 4, 3: 2 },
};
/** Quadros por segundo com que as animações foram criadas (BootScene). */
const ANIM_FPS = 8;
/** Deslocamento vertical da sombra projetada (o desfoque a empurra um pouco para baixo). */
const CAST_Y = -12;
/** Opacidade das sombras projetadas: suave, a areia aparece através dela. */
const SHADOW_ALPHA = 0.45;
/** Distância entre os camelos, em pixels do sprite. */
const CAMEL_SPACING = 104;

/**
 * Qual cenário o menu usa: a imagem feita no PixelLab ou o pintado por código
 * (menuBackdrop). Os dois ficam no projeto para comparar.
 */
const MENU_ART: 'pixellab' | 'codigo' = 'codigo';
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
const PRINT_LIFE_MS = 14000;

interface Grain {
  dot: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  life: number;
  /** Altura do chão onde o grão caiu. */
  floor: number;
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
  private walkers: { sprite: Phaser.GameObjects.Sprite; anim: string; last: string; drop: number; ground: number }[] = [];
  /** Silhuetas projetadas no chão, cada uma copiando o quadro do seu dono. */
  /** Sombras projetadas, num grupo à parte para ficarem por baixo das pegadas. */
  private shadows!: Phaser.GameObjects.Container;
  /**
   * Recorte das sombras: só a areia abaixo da linha em que a caravana pisa. A sombra deita no
   * chão; o que passasse acima dessa linha ficaria "de pé" no ar, atrás dos animais.
   */
  private shadowMask!: Phaser.GameObjects.Graphics;
  private casts: { cast: Phaser.GameObjects.Sprite; owner: Phaser.GameObjects.Sprite; dy: number }[] = [];

  constructor() {
    super('MainMenu');
  }

  create(): void {
    this.darken();
    for (const key of ['menu-fundo', 'menu-meio', 'menu-frente']) {
      if (!this.textures.exists(key)) this.textures.createCanvas(key, 1, 1);
    }
    this.back = this.add.image(0, 0, 'menu-fundo').setOrigin(0, 0);
    this.middle = this.add.image(0, 0, 'menu-meio').setOrigin(0, 0).setVisible(false);
    this.shadows = this.add.container(0, 0);
    this.shadowMask = this.make.graphics({}, false);
    this.shadows.enableFilters();
    this.shadows.filters?.external.addMask(this.shadowMask);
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

  /**
   * Liga o escurecimento da cena (`.menu-scene` no CSS). Quem liga é a cena, e não os botões do
   * React, para as cores claras não aparecerem enquanto o jogo abre ou o mundo é gerado.
   */
  private darken(): void {
    const holder = this.game.canvas.parentElement;
    holder?.classList.add('menu-scene');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      // Só tira depois que a próxima cena desenhou, senão o menu pisca claro por um quadro.
      this.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
        if (!this.scene.isActive()) holder?.classList.remove('menu-scene');
      });
    });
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

    this.followGround(dt);
    this.checkSteps();
    for (let i = this.grains.length - 1; i >= 0; i--) {
      const g = this.grains[i];
      g.life -= dt;
      g.vy += 260 * scale * dt; // gravidade
      g.dot.x += g.vx * dt;
      g.dot.y += g.vy * dt;
      g.dot.setAlpha(Math.max(0, Math.min(1, g.life / 0.25)));
      if (g.life <= 0 || g.dot.y > g.floor) {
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
    // flat: quanto a silhueta é achatada. lean: quanto ela tomba para a esquerda, em graus.
    // Uma pessoa é fina: em pé, achatada como o camelo, a sombra dela virava um borrão
    // ou um risco reto para baixo; por isso a dela tomba e fica deitada na areia.
    // dy: quanto descer a sombra, em pixels da arte, para ela começar bem rente aos pés.
    const cast = (owner: Phaser.GameObjects.Sprite, dy = 0, flat = 0.28, lean = 0, wide = 1) => {
      const c = this.add
        .sprite(owner.x, CAST_Y, owner.texture.key)
        .setOrigin(owner.originX, owner.originY)
        // Espelhada para baixo e achatada: a silhueta deitada no chão. Sem esticar nem deslocar
        // na horizontal, para cada pata da sombra nascer embaixo da pata de verdade.
        .setScale(wide, -flat)
        .setAngle(lean)
        .setTint(0x2a1a14)
        .setAlpha(SHADOW_ALPHA);
      // Bordas esfumaçadas: desfoque leve, só na sombra (o sprite continua nítido).
      c.enableFilters();
      c.filters?.internal.addBlur(1, 1.5, 1.5, 1);
      this.casts.push({ cast: c, owner, dy });
      return c;
    };

    // Âncoras no ponto em que os pés tocam o chão em cada quadro.
    const walker = this.add.sprite(60, 0, 'caravaneiro-andando-leste-0').setOrigin(0.5, 73 / 88);
    walker.play('caravaneiro-andando-leste');
    walker.anims.timeScale = CARAVAN_SPEED / STRIDE['caravaneiro-andando-leste'] / ANIM_FPS;
    this.leaveTracks(walker, 'caravaneiro-andando-leste');
    this.shadows.add(cast(walker, 5));
    container.add(walker);

    for (let i = 0; i < 3; i++) {
      const x = -18 - i * CAMEL_SPACING;
      const camel = this.add.sprite(x, 0, 'camelo-andando-leste-0').setOrigin(0.5, 110 / 136);
      // Cada camelo começa num quadro diferente, para não andarem em sincronia.
      camel.play({ key: 'camelo-andando-leste', startFrame: (i * 3) % 8 });
      camel.anims.timeScale = CARAVAN_SPEED / STRIDE['camelo-andando-leste'] / ANIM_FPS;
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
    this.drawShadowMask(width, height);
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
    this.walkers.push({ sprite, anim, last: '', drop: 0, ground: 0 });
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
    const y = Math.round(this.caravan.y + sprite.y * scale);
    const purple = MENU_ART === 'pixellab';
    // Pegada: um rebaixo escuro com a borda de trás clara (a areia empurrada).
    // Pegada: só um rebaixo escuro e arredondado, sem borda clara (que emendava numa linha).
    // Cada uma cai numa altura um pouco diferente, para as pegadas não formarem um risco contínuo.
    const dark = purple ? 0x14040f : 0x3a180e;
    const py = y + Phaser.Math.Between(0, 2) * scale;
    const deep = Math.max(1, ph - 1);
    const hole = this.add.rectangle(x, py, pw * scale, deep * scale, dark, 0.4).setOrigin(0.5, 0);
    const lip = this.add.rectangle(x, py + deep * scale, (pw - 2) * scale, scale, dark, 0.28).setOrigin(0.5, 0);
    this.marks.add([hole, lip]);
    this.tweens.add({
      targets: [hole, lip],
      alpha: 0,
      delay: PRINT_LIFE_MS * 0.4,
      duration: PRINT_LIFE_MS * 0.6,
      onComplete: () => {
        hole.destroy();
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
        floor: y + 2 * scale,
      });
    }
  }

  /** Altura do chão na tela, na posição x da tela (a mesma curva pintada no fundo). */
  private groundAt(x: number): number {
    const scale = this.caravan.scaleX;
    const { width, height } = this.scale;
    return trailY(x / scale, Math.ceil(width / scale), Math.ceil(height / scale)) * scale;
  }

  /**
   * Põe os pés de cada animal em cima da areia. A altura vai em passos de 1 pixel da tela
   * (não de 1 pixel da arte), e a descida dos quadros com as patas no ar é suavizada,
   * para o corpo subir e descer sem trancos. A sombra fica presa ao chão, sem acompanhar o corpo.
   */
  private followGround(dt: number): void {
    const scale = this.caravan.scaleX;
    const ease = 1 - Math.exp(-dt * 18);
    for (const w of this.walkers) {
      const { sprite, anim } = w;
      const sx = this.caravan.x + sprite.x * scale;
      const key = sprite.texture.key;
      const target = DROP[anim][Number(key.slice(key.lastIndexOf('-') + 1))] ?? 0;
      w.drop += (target - w.drop) * ease;
      w.ground = (this.groundAt(sx) - this.caravan.y) / scale;
      sprite.y = Math.round((w.ground + w.drop) * scale) / scale;
    }
    for (const { cast, owner, dy } of this.casts) {
      const w = this.walkers.find((x) => x.sprite === owner);
      cast.y = Math.round(((w?.ground ?? 0) + CAST_Y + dy) * scale) / scale;
    }
  }

  /** Pinta o recorte das sombras: tudo abaixo da linha do chão da caravana. */
  private drawShadowMask(width: number, height: number): void {
    const g = this.shadowMask.clear().fillStyle(0xffffff, 1);
    const points: Phaser.Math.Vector2[] = [];
    for (let x = 0; x <= width + 4; x += 4) points.push(new Phaser.Math.Vector2(x, Math.floor(this.groundAt(x))));
    points.push(new Phaser.Math.Vector2(width + 4, height), new Phaser.Math.Vector2(0, height));
    g.fillPoints(points, true);
  }
}
