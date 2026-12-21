import Phaser from 'phaser';
import { CAMP_FIRE, CAMP_PLAYER, campLayout, campScale, campToScreen, type CampCamel, type CampLayout, type CampStation } from '../camp/layout';
import { paintCampGround } from '../camp/ground';
import { defaultAppearance, type Appearance } from '../characters/appearance';
import { CharacterSprites } from '../characters/sprites';
import { gameEvents } from '../events';
import { getActiveSession, type WorldSession } from '../world/session';
import { pixelShadowTexture } from './drawing';

/** Lado de cada bloco de areia, pintado só quando aparece na tela. */
const GROUND_BLOCK = 160;
/** Quanto o cursor anda, em pixels da tela, para o clique virar arrasto. */
const DRAG_THRESHOLD = 5;
const PLAYER_KEY = 'camp-jogador';
const GLOW_KEY = 'camp-brilho';
const PLAYER_FPS = 6;
/** Ordem de desenho: chão, sombras, objetos (pela altura na tela), noite, fogo e nomes. */
const DEPTH = { ground: -10000, shadow: -9000, night: 9000, fire: 9100, label: 9500 };
const FLAME_FRAMES = 6;
const CAMEL_KEY = 'camelo-andando-leste-0';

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
  private plan!: CampLayout;
  private ground = new Set<string>();
  private drag: { x: number; y: number; scrollX: number; scrollY: number; moved: boolean } | null = null;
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

    this.plan = campLayout(session.crew, session.camels);
    this.ground = new Set();
    this.drag = null;
    const { bounds } = this.plan;
    this.night = this.add
      .rectangle(bounds.x, bounds.y, bounds.width, bounds.height, 0x1c1030, 0)
      .setOrigin(0)
      .setDepth(DEPTH.night);

    for (const o of [CAMP_FIRE, ...this.plan.decor]) this.place(o.art, o.tx, o.ty);
    this.lightFire();
    for (const station of this.plan.stations) {
      const parts: Drawn[] = station.objects.map((o) => this.place(o.art, o.tx, o.ty));
      if (station.id === 'transportes') parts.push(...this.plan.camels.map((c) => this.placeCamel(c)));
      this.addStation(station, parts);
    }
    void this.placePlayer();

    this.setupDrag();
    this.cameras.main.centerOn(0, 0);
    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
      for (const key of this.ground) this.textures.remove(key);
      this.ground.clear();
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
    this.updateGround();
  }

  /** Põe um objeto (com a sombra) no chão da casa (tx, ty). */
  private place(art: string, tx: number, ty: number): Phaser.GameObjects.Image {
    const { x, y } = campToScreen(tx, ty);
    const a = this.art[art];
    const put = (key: string) => this.add.image(Math.round(x) - a.x, Math.round(y) - a.y, key).setOrigin(0);
    put(`camp-${art}-sombra`).setDepth(DEPTH.shadow);
    return put(`camp-${art}`).setDepth(y);
  }

  private lightFire(): void {
    const { x, y } = campToScreen(CAMP_FIRE.tx, CAMP_FIRE.ty);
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

  private placeCamel({ tx, ty, flip }: CampCamel): Phaser.GameObjects.Image {
    const at = campToScreen(tx, ty);
    const x = Math.round(at.x);
    const y = Math.round(at.y);
    this.add.image(x + 4, y, pixelShadowTexture(this, 76, 20)).setDepth(DEPTH.shadow);
    return this.add
      .image(x, y, CAMEL_KEY)
      .setOrigin(0.5, 107 / 136)
      .setFlipX(flip)
      .setDepth(y);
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
    this.makeClickable(view, body);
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
    // O nome fica embaixo do objeto principal: a primeira barraca, o primeiro curral.
    const main = station.id === 'transportes' ? [parts[0], parts[1], parts[2]] : [parts[0]];
    const area = main.map((p) => p.getBounds()).reduce((a, b) => Phaser.Geom.Rectangle.Union(a, b));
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
    for (const p of parts) this.makeClickable(view, p);
  }

  /** Área clicável de uma peça: cada uma tem a sua, para sobrar areia livre entre elas. */
  private makeClickable(view: StationView, part: Drawn): void {
    const box = part.getBounds();
    // O quadro do camelo tem muita margem vazia em volta do desenho.
    if (part.texture.key === CAMEL_KEY) Phaser.Geom.Rectangle.Inflate(box, -22, -28);
    const zone = this.add.zone(box.x, box.y, box.width, box.height).setOrigin(0).setDepth(part.depth);
    zone.setInteractive({ useHandCursor: true });
    zone.on('pointerover', () => !this.drag?.moved && this.highlight(view));
    zone.on('pointerout', () => this.hovered === view && this.highlight(null));
    // Soltar o botão depois de arrastar o mapa não abre nada.
    zone.on('pointerup', () => this.drag && !this.drag.moved && gameEvents.emit('camp-open', view.station.id));
  }

  /** Arrastar com o mouse (ou o dedo) move o mapa, até o limite da areia. */
  private setupDrag(): void {
    const cam = this.cameras.main;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.drag = { x: p.x, y: p.y, scrollX: cam.scrollX, scrollY: cam.scrollY, moved: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const d = this.drag;
      if (!d || !p.isDown) return;
      const dx = p.x - d.x;
      const dy = p.y - d.y;
      if (!d.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
        d.moved = true;
        this.highlight(null);
      }
      if (d.moved) this.scrollTo(d.scrollX - dx / cam.zoom, d.scrollY - dy / cam.zoom);
    });
    // Vem depois dos objetos: eles ainda leem o arrasto ao soltar o botão.
    const end = () => (this.drag = null);
    this.input.on('pointerup', end);
    this.input.on('pointerupoutside', end);
  }

  /** Move a câmera sem passar da areia. */
  private scrollTo(x: number, y: number): void {
    const cam = this.cameras.main;
    const b = this.plan.bounds;
    // O zoom é em volta do meio da câmera; metade da parte visível para cada lado.
    const clamp = (v: number, size: number, from: number, length: number) => {
      const half = size / cam.zoom / 2;
      const mid = Math.max(from + half, Math.min(from + length - half, v + size / 2));
      return (length < half * 2 ? from + length / 2 : mid) - size / 2;
    };
    cam.setScroll(clamp(x, cam.width, b.x, b.width), clamp(y, cam.height, b.y, b.height));
  }

  /** Pinta os blocos de areia que apareceram na tela. */
  private updateGround(): void {
    const cam = this.cameras.main;
    const halfW = cam.width / cam.zoom / 2;
    const halfH = cam.height / cam.zoom / 2;
    const midX = cam.scrollX + cam.width / 2;
    const midY = cam.scrollY + cam.height / 2;
    const block = (v: number) => Math.floor(v / GROUND_BLOCK);
    for (let by = block(midY - halfH - 1); by <= block(midY + halfH + 1); by++) {
      for (let bx = block(midX - halfW - 1); bx <= block(midX + halfW + 1); bx++) {
        const key = `camp-chao-${bx}-${by}`;
        if (this.ground.has(key)) continue;
        const x = bx * GROUND_BLOCK;
        const y = by * GROUND_BLOCK;
        this.textures.addCanvas(key, paintCampGround(x, y, GROUND_BLOCK, GROUND_BLOCK, this.plan.trodden));
        this.add.image(x, y, key).setOrigin(0).setDepth(DEPTH.ground);
        this.ground.add(key);
      }
    }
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

  /** Ajusta a ampliação à janela, sem sair do lugar que o jogador está olhando. */
  private layout(): void {
    const { width, height } = this.scale;
    const zoom = campScale(width, height);
    const cam = this.cameras.main;
    cam.setZoom(zoom);
    this.scrollTo(cam.scrollX, cam.scrollY);
    for (const v of this.views.values()) v.label.setScale(1 / zoom);
    this.updateGround();
  }
}
