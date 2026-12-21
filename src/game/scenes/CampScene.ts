import Phaser from 'phaser';
import { CAMP_CAMELS, CAMP_DECOR, CAMP_PLAYER, CAMP_STATIONS, campScale, campToScreen, type CampStation } from '../camp/layout';
import { paintCampGround } from '../camp/ground';
import { defaultAppearance, type Appearance } from '../characters/appearance';
import { CharacterSprites } from '../characters/sprites';
import { gameEvents } from '../events';
import { getActiveSession, type WorldSession } from '../world/session';
import { pixelShadowTexture } from './drawing';

const GROUND_KEY = 'camp-chao';
const PLAYER_KEY = 'camp-jogador';
const GLOW_KEY = 'camp-brilho';
const PLAYER_FPS = 6;
/** Ordem de desenho: chão, sombras, objetos (pela altura na tela), noite, fogo e nomes. */
const DEPTH = { ground: -10000, shadow: -9000, night: 9000, fire: 9100, label: 9500 };
const FLAME_FRAMES = 6;

interface ArtInfo {
  w: number;
  h: number;
  /** Ponto da imagem que fica no centro do chão do objeto. */
  x: number;
  y: number;
}

type Drawn = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;

interface StationView {
  station: CampStation;
  parts: Drawn[];
  outline: Drawn[];
  label: Phaser.GameObjects.Text;
}

let characters: Promise<CharacterSprites> | null = null;

/** Acampamento da caravana em visão isométrica: cada objeto abre uma parte da gestão. */
export class CampScene extends Phaser.Scene {
  private session!: WorldSession;
  private art!: Record<string, ArtInfo>;
  private ground!: Phaser.GameObjects.Image;
  private night!: Phaser.GameObjects.Rectangle;
  private glow!: Phaser.GameObjects.Image;
  private views = new Map<string, StationView>();
  private hovered: StationView | null = null;
  private player: { sprites: CharacterSprites; look: Appearance; frame: number } | null = null;

  constructor() {
    super('Camp');
  }

  create(): void {
    const session = getActiveSession();
    if (!session) return;
    this.session = session;
    this.art = this.cache.json.get('camp-manifest') as Record<string, ArtInfo>;
    this.views = new Map();
    this.hovered = null;
    this.player = null;
    // Só em desenvolvimento: permite inspecionar a cena pelo console (window.__acampamento).
    if (import.meta.env.DEV) (globalThis as { __acampamento?: CampScene }).__acampamento = this;

    if (!this.textures.exists(GROUND_KEY)) this.textures.addCanvas(GROUND_KEY, paintCampGround(8, 8));
    this.ground = this.add.image(0, 0, GROUND_KEY).setDepth(DEPTH.ground);
    this.night = this.add.rectangle(0, 0, 10, 10, 0x1c1030, 0).setDepth(DEPTH.night);

    for (const o of CAMP_DECOR) this.place(o.art, o.tx, o.ty);
    for (const station of CAMP_STATIONS) {
      const parts: Drawn[] = station.objects.map((o) => this.place(o.art, o.tx, o.ty));
      if (station.id === 'membros') parts.push(this.lightFire(station.objects[0].tx, station.objects[0].ty));
      if (station.id === 'transportes') parts.push(...this.placeCamels());
      this.addStation(station, parts);
    }
    void this.placePlayer();

    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
      this.input.setDefaultCursor('default');
    });
  }

  update(time: number): void {
    if (!this.session) return;
    const dark = this.session.sky.darkness;
    this.night.setFillStyle(0x1c1030, dark);
    // De dia o brilho da fogueira quase não aparece; à noite ele tremula em volta dela.
    this.glow.setAlpha((0.12 + dark * 0.75) * (0.9 + 0.1 * Math.sin(time / 130) * Math.sin(time / 47)));
    this.drawPlayer(Math.floor((time / 1000) * PLAYER_FPS));
  }

  /** Põe um objeto (com a sombra) no chão da casa (tx, ty). */
  private place(art: string, tx: number, ty: number): Phaser.GameObjects.Image {
    const { x, y } = campToScreen(tx, ty);
    const a = this.art[art];
    const put = (key: string) => this.add.image(Math.round(x) - a.x, Math.round(y) - a.y, key).setOrigin(0);
    put(`camp-${art}-sombra`).setDepth(DEPTH.shadow);
    return put(`camp-${art}`).setDepth(y);
  }

  private lightFire(tx: number, ty: number): Phaser.GameObjects.Sprite {
    const { x, y } = campToScreen(tx, ty);
    if (!this.anims.exists('camp-chama')) {
      this.anims.create({
        key: 'camp-chama',
        frames: this.anims.generateFrameNumbers('camp-chama', { start: 0, end: FLAME_FRAMES - 1 }),
        frameRate: 9,
        repeat: -1,
      });
    }
    this.glow = this.add
      .image(x, y - 6, this.glowTexture())
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(DEPTH.fire - 1);
    // A chama fica acima da camada da noite: ela ilumina, então não escurece.
    const flame = this.add
      .sprite(Math.round(x), Math.round(y) - 1, 'camp-chama', 0)
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.fire);
    flame.play('camp-chama');
    return flame;
  }

  /** Clarão da fogueira no chão: uma elipse 2:1 em degraus, sem degradê liso. */
  private glowTexture(): string {
    if (this.textures.exists(GLOW_KEY)) return GLOW_KEY;
    const w = 320;
    const h = 160;
    const tex = this.textures.createCanvas(GLOW_KEY, w, h)!;
    const ctx = tex.getContext();
    const steps = 9;
    ctx.fillStyle = 'rgba(255, 140, 50, 0.055)';
    for (let i = 0; i < steps; i++) {
      const rx = (w / 2) * (1 - i / steps);
      for (let y = 0; y < h; y++) {
        const dy = (y + 0.5 - h / 2) / (rx / 2);
        const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - dy * dy)));
        if (half > 0) ctx.fillRect(w / 2 - half, y, half * 2, 1);
      }
    }
    tex.refresh();
    return GLOW_KEY;
  }

  private placeCamels(): Phaser.GameObjects.Image[] {
    return CAMP_CAMELS.slice(0, this.session.camels).map(({ tx, ty, flip }) => {
      const { x, y } = campToScreen(tx, ty);
      this.add.image(x + 4, y, pixelShadowTexture(this, 76, 20)).setDepth(DEPTH.shadow);
      return this.add
        .image(x, y, 'camelo-andando-leste-0')
        .setOrigin(0.5, 107 / 136)
        .setFlipX(flip)
        .setDepth(y);
    });
  }

  /** O personagem do jogador, com a aparência escolhida na criação, em pé junto da fogueira. */
  private async placePlayer(): Promise<void> {
    characters ??= CharacterSprites.load(`${import.meta.env.BASE_URL}sprites/personagens/`);
    let sprites: CharacterSprites;
    try {
      sprites = await characters;
    } catch {
      characters = null; // tenta de novo na próxima vez que o acampamento abrir
      return;
    }
    // O acampamento pode ter sido fechado enquanto as folhas carregavam.
    if (!this.sys.isActive() || this.player) return;
    // Saves antigos não têm personagem: usa a aparência padrão.
    const look = this.session.state.player?.appearance ?? defaultAppearance('masculino', sprites.catalog('masculino'));
    const info = sprites.animation(look.body, 'parado');
    if (this.textures.exists(PLAYER_KEY)) this.textures.remove(PLAYER_KEY);
    this.textures.createCanvas(PLAYER_KEY, info.frameWidth, info.frameHeight);
    this.player = { sprites, look, frame: -1 };
    this.drawPlayer(0);
    const { x, y } = campToScreen(CAMP_PLAYER.tx, CAMP_PLAYER.ty);
    this.add.image(x + 1, y, pixelShadowTexture(this, 26, 10)).setDepth(DEPTH.shadow);
    const body = this.add
      .image(x, y, PLAYER_KEY)
      .setOrigin(0.5, (info.footY ?? info.frameHeight) / info.frameHeight)
      .setDepth(y);
    const view = this.views.get('membros')!;
    view.parts.push(body);
    if (this.hovered === view) this.highlight(view);
  }

  private drawPlayer(frame: number): void {
    const p = this.player;
    if (!p || p.frame === frame) return;
    p.frame = frame;
    const tex = this.textures.get(PLAYER_KEY) as Phaser.Textures.CanvasTexture;
    const info = p.sprites.animation(p.look.body, 'parado');
    tex.context.clearRect(0, 0, info.frameWidth, info.frameHeight);
    p.sprites.draw(tex.context, p.look, 'parado', 'south-west', frame, info.frameWidth / 2, info.footY ?? info.frameHeight, 1);
    tex.refresh();
  }

  private addStation(station: CampStation, parts: Drawn[]): void {
    const area = parts.map((p) => p.getBounds()).reduce((a, b) => Phaser.Geom.Rectangle.Union(a, b));
    const label = this.add
      .text(area.centerX, area.bottom + 2, station.label, {
        fontFamily: 'Georgia, serif',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#f2d29b',
        stroke: '#2a1a14',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 0)
      .setResolution(2)
      .setDepth(DEPTH.label);
    const view: StationView = { station, parts, outline: [], label };
    this.views.set(station.id, view);
    const zone = this.add.zone(area.x, area.y, area.width, area.height + 14).setOrigin(0);
    zone.setInteractive({ useHandCursor: true });
    zone.on('pointerover', () => this.highlight(view));
    zone.on('pointerout', () => this.hovered === view && this.highlight(null));
    zone.on('pointerup', () => gameEvents.emit('camp-open', station.id));
  }

  /** Contorno dourado de 1 pixel em volta do objeto sob o cursor. */
  private highlight(view: StationView | null): void {
    if (this.hovered) {
      for (const o of this.hovered.outline) o.destroy();
      this.hovered.outline = [];
      this.hovered.label.setColor('#f2d29b');
    }
    this.hovered = view;
    if (!view) return;
    view.label.setColor('#fff3d0');
    for (const p of view.parts) {
      // A chama muda de forma a cada quadro; o contorno fica só nas pedras.
      if (p.depth >= DEPTH.night) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ghost = this.add
          .image(p.x + dx, p.y + dy, p.texture.key, p.frame.name)
          .setOrigin(p.originX, p.originY)
          .setFlipX(p.flipX)
          .setTint(0xffd27a)
          .setTintMode(Phaser.TintModes.FILL)
          .setDepth(p.depth - 0.01);
        view.outline.push(ghost);
      }
    }
  }

  /** Ajusta a ampliação à janela e repinta a areia para cobrir a tela inteira. */
  private layout(): void {
    const { width, height } = this.scale;
    const zoom = campScale(width, height);
    // Medidas pares, para o meio da areia cair num pixel inteiro.
    const w = Math.ceil(width / zoom / 2) * 2 + 2;
    const h = Math.ceil(height / zoom / 2) * 2 + 2;
    this.cameras.main.setZoom(zoom).centerOn(0, 0);
    this.night.setSize(w, h).setOrigin(0.5);
    for (const v of this.views.values()) v.label.setScale(1 / zoom);
    if (this.ground.width === w && this.ground.height === h) return;
    this.textures.remove(GROUND_KEY);
    this.textures.addCanvas(GROUND_KEY, paintCampGround(w, h));
    this.ground.setTexture(GROUND_KEY);
  }
}
