import Phaser from 'phaser';
import { campToScreen, isoZooms, type Rect, type Trodden } from '../camp/layout';
import { paintCampGround } from '../camp/ground';
import { sharedCharacterSprites, type CharacterSprites } from '../characters/sprites';
import { gameEvents } from '../events';
import { getActiveSession, type WorldSession } from '../world/session';
import { pixelShadowTexture } from './drawing';

/** Lado de cada bloco de areia, pintado só quando aparece na tela. */
const GROUND_BLOCK = 160;
/** Quanto o cursor anda, em pixels da tela, para o clique virar arrasto. */
const DRAG_THRESHOLD = 5;
/** Sobra da camada da noite em volta do mapa, para telas maiores que ele. */
const NIGHT_EDGE = 1500;
const PLAYER_KEY = 'iso-jogador';
const PLAYER_FPS = 6;
/** Ordem de desenho: chão, sombras, objetos (pela altura na tela), noite, fogo e nomes. */
export const DEPTH = { ground: -10000, shadow: -9000, night: 9000, fire: 9100, label: 9500 };

interface ArtInfo {
  w: number;
  h: number;
  /** Ponto da imagem que fica no centro do chão do objeto. */
  x: number;
  y: number;
}

export type Drawn = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;

interface StationView {
  station: { id: string; label: string };
  parts: Drawn[];
  outline: Drawn[];
  label: Phaser.GameObjects.Text;
}

/**
 * Base das cenas isométricas da caravana parada (acampamento e localidades): o chão de areia,
 * os objetos, os lugares que abrem ao clicar, a noite e a câmera, que se move arrastando.
 */
export abstract class IsoScene extends Phaser.Scene {
  protected session!: WorldSession;
  private art!: Record<string, ArtInfo>;
  private map!: { bounds: Rect; trodden: Trodden };
  private ground = new Set<string>();
  private drag: { x: number; y: number; scrollX: number; scrollY: number; moved: boolean } | null = null;
  /** Ponto da cena no meio da tela: continua lá quando a janela muda de tamanho. */
  private center = { x: 0, y: 0 };
  /** Pixels reais da tela em cada pixel do navegador. */
  private dpr = 1;
  private zooms = { min: 1, max: 1, start: 1 };
  private zoomTarget = 1;
  /** Zoom escolhido pelo jogador nesta cena. */
  private chosenZoom: number | null = null;
  /** Abre sempre no zoom mais distante, em vez de lembrar o último escolhido. */
  protected opensFar = false;
  /** Cena sempre clara, seja qual for a hora. */
  protected daylight = false;
  /** Ponto da tela que fica parado enquanto o zoom anda. */
  private zoomAnchor = { x: 0, y: 0 };
  private night!: Phaser.GameObjects.Rectangle;
  /** Mostra o nome de um lugar só com o mouse em cima. */
  protected labelsOnHover = false;
  private views = new Map<string, StationView>();
  private hovered: StationView | null = null;
  private player: { sprites: CharacterSprites; frame: number } | null = null;

  /** Põe os objetos da cena e devolve o tamanho do mapa e onde a areia é pisada. */
  protected abstract build(session: WorldSession): { bounds: Rect; trodden: Trodden };
  /** Abre o lugar clicado. */
  protected abstract open(id: string): void;

  create(): void {
    const session = getActiveSession();
    if (!session) return;
    this.session = session;
    this.art = { ...this.cache.json.get('camp-manifest'), ...this.cache.json.get('town-manifest') };
    this.views = new Map();
    this.hovered = null;
    this.player = null;
    this.ground = new Set();
    this.drag = null;
    this.map = this.build(session);
    const { bounds } = this.map;
    this.night = this.add
      .rectangle(bounds.x - NIGHT_EDGE, bounds.y - NIGHT_EDGE, bounds.width + 2 * NIGHT_EDGE, bounds.height + 2 * NIGHT_EDGE, 0x1c1030, 0)
      .setOrigin(0)
      .setDepth(DEPTH.night);

    this.setupDrag();
    this.center = { x: 0, y: 0 };
    if (this.opensFar) this.chosenZoom = null;
    this.fitResolution();
    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    const offZoom = gameEvents.on('world-zoom-to', (req) => {
      const { width, height } = this.scale;
      this.zoomTo('step' in req ? this.zoomTarget + req.step : this.zooms.min + req.level, { x: width / 2, y: height / 2 });
    });
    const offAsk = gameEvents.on('world-zoom-ask', () => this.emitZoom());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
      offZoom();
      offAsk();
      this.restoreResolution();
      for (const key of this.ground) this.textures.remove(key);
      this.ground.clear();
      this.input.setDefaultCursor('default');
    });
  }

  update(time: number, delta = 16): void {
    if (!this.session) return;
    // A janela foi para uma tela com outra escala.
    if (window.devicePixelRatio !== this.dpr && this.fitResolution()) this.layout();
    this.stepZoom(Math.min(delta, 100) / 1000);
    this.night.setFillStyle(0x1c1030, this.daylight ? 0 : this.session.sky.darkness);
    this.drawPlayer(Math.floor((time / 1000) * PLAYER_FPS));
    this.updateGround();
  }

  /** Se o botão está sendo solto depois de arrastar o mapa. */
  protected get dragged(): boolean {
    return !!this.drag?.moved;
  }

  /** Põe um objeto (com a sombra) no chão da casa (tx, ty). */
  protected place(art: string, tx: number, ty: number): Phaser.GameObjects.Image {
    const { x, y } = campToScreen(tx, ty);
    const a = this.art[art];
    const put = (key: string) => this.add.image(Math.round(x) - a.x, Math.round(y) - a.y, key).setOrigin(0);
    put(`iso-${art}-sombra`).setDepth(DEPTH.shadow);
    return put(`iso-${art}`).setDepth(y);
  }

  /** O personagem do jogador, com a aparência escolhida na criação, em pé na casa (tx, ty). */
  protected async placePlayer({ tx, ty }: { tx: number; ty: number }, stationId?: string): Promise<void> {
    let sprites: CharacterSprites;
    try {
      sprites = await sharedCharacterSprites();
    } catch {
      return; // sem as folhas, a cena funciona sem o personagem
    }
    // A cena pode ter sido fechada enquanto as folhas carregavam.
    if (!this.sys.isActive() || this.player) return;
    const info = sprites.animation(this.session.members[0].appearance.body, 'parado');
    if (this.textures.exists(PLAYER_KEY)) this.textures.remove(PLAYER_KEY);
    this.textures.createCanvas(PLAYER_KEY, info.frameWidth, info.frameHeight);
    this.player = { sprites, frame: -1 };
    this.drawPlayer(0);
    const { x, y } = campToScreen(tx, ty);
    this.add.image(x + 1, y, pixelShadowTexture(this, 26, 10)).setDepth(DEPTH.shadow);
    const body = this.add
      .image(x, y, PLAYER_KEY)
      .setOrigin(0.5, (info.footY ?? info.frameHeight) / info.frameHeight)
      .setDepth(y);
    const view = stationId && this.views.get(stationId);
    if (!view) return;
    view.parts.push(body);
    this.makeClickable(view, body);
    if (this.hovered === view) this.highlight(view);
  }

  private drawPlayer(frame: number): void {
    const p = this.player;
    if (!p || p.frame === frame) return;
    p.frame = frame;
    const tex = this.textures.get(PLAYER_KEY) as Phaser.Textures.CanvasTexture;
    const { appearance: look, equipment } = this.session.members[0];
    const anim = p.sprites.pose(look.body, 'parado', equipment);
    const info = p.sprites.animation(look.body, anim);
    tex.context.clearRect(0, 0, info.frameWidth, info.frameHeight);
    p.sprites.draw(tex.context, look, anim, 'south-west', frame, info.frameWidth / 2, info.footY ?? info.frameHeight, 1, equipment);
    tex.refresh();
  }

  /** Um lugar clicável: `main` são as peças que ficam em cima do nome. */
  protected addStation(station: { id: string; label: string }, parts: Drawn[], main: Drawn[] = [parts[0]]): void {
    const area = main.map((p) => p.getBounds()).reduce((a, b) => Phaser.Geom.Rectangle.Union(a, b));
    const label = this.add
      .text(area.centerX, area.bottom + 2, station.label, {
        fontFamily: "'Jersey 10', Georgia, serif",
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#f2d29b',
        stroke: '#2a1a14',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 0)
      .setResolution(2)
      .setDepth(DEPTH.label)
      .setVisible(!this.labelsOnHover);
    const view: StationView = { station, parts, outline: [], label };
    this.views.set(station.id, view);
    for (const p of parts) this.makeClickable(view, p);
  }

  /** Margem vazia do desenho de uma peça, que não deve ser clicável. */
  protected trim(_part: Drawn): { x: number; y: number } {
    return { x: 0, y: 0 };
  }

  /** Área clicável de uma peça: cada uma tem a sua, para sobrar areia livre entre elas. */
  private makeClickable(view: StationView, part: Drawn): void {
    const box = part.getBounds();
    const trim = this.trim(part);
    Phaser.Geom.Rectangle.Inflate(box, -trim.x, -trim.y);
    const zone = this.add.zone(box.x, box.y, box.width, box.height).setOrigin(0).setDepth(part.depth);
    zone.setInteractive({ useHandCursor: true });
    zone.on('pointerover', () => !this.drag?.moved && this.highlight(view));
    zone.on('pointerout', () => this.hovered === view && this.highlight(null));
    // Soltar o botão depois de arrastar o mapa não abre nada.
    zone.on('pointerup', () => this.drag && !this.drag.moved && this.open(view.station.id));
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
    this.input.on('wheel', (p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
      if (dy && !this.drag) this.zoomTo(this.zoomTarget + (dy > 0 ? -1 : 1), { x: p.x, y: p.y });
    });
  }

  /** Move a câmera sem passar da areia. */
  private scrollTo(x: number, y: number): void {
    const cam = this.cameras.main;
    const b = this.map.bounds;
    // O zoom é em volta do meio da câmera; metade da parte visível para cada lado.
    const clamp = (v: number, size: number, from: number, length: number) => {
      const half = size / cam.zoom / 2;
      const mid = Math.max(from + half, Math.min(from + length - half, v + size / 2));
      return (length < half * 2 ? from + length / 2 : mid) - size / 2;
    };
    cam.setScroll(clamp(x, cam.width, b.x, b.width), clamp(y, cam.height, b.y, b.height));
    this.center = { x: cam.scrollX + cam.width / 2, y: cam.scrollY + cam.height / 2 };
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
        const key = `iso-chao-${bx}-${by}`;
        if (this.ground.has(key)) continue;
        const x = bx * GROUND_BLOCK;
        const y = by * GROUND_BLOCK;
        this.textures.addCanvas(key, paintCampGround(x, y, GROUND_BLOCK, GROUND_BLOCK, this.map.trodden));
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
      this.hovered.label.setColor('#f2d29b').setVisible(!this.labelsOnHover);
    }
    this.hovered = view;
    if (!view) return;
    view.label.setColor('#fff3d0').setVisible(true);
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

  /**
   * Desenha nos pixels reais da tela. Com a escala do sistema em 125% ou 150%, o navegador
   * esticaria a imagem pronta e os pixels da arte sairiam uns maiores que os outros.
   * Devolve se algo mudou.
   */
  private fitResolution(): boolean {
    const { scale } = this;
    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(scale.parentSize.width * dpr);
    const height = Math.round(scale.parentSize.height * dpr);
    if (scale.scaleMode === Phaser.Scale.NONE && this.dpr === dpr && scale.width === width && scale.height === height) return false;
    this.dpr = dpr;
    scale.scaleMode = Phaser.Scale.NONE;
    scale.zoom = 1 / dpr;
    scale.resize(width, height);
    // O Phaser arredonda o tamanho na página, e isso esticaria a imagem de novo.
    scale.canvas.style.width = `${width / dpr}px`;
    scale.canvas.style.height = `${height / dpr}px`;
    return true;
  }

  /** Devolve o canvas às outras cenas, que usam os pixels do navegador. */
  private restoreResolution(): void {
    // A propriedade falta nos tipos do Phaser: o jogo inteiro está fechando.
    if ((this.game as unknown as { pendingDestroy: boolean }).pendingDestroy) return;
    this.scale.scaleMode = Phaser.Scale.RESIZE;
    this.scale.zoom = 1;
    this.scale.canvas.style.width = '';
    this.scale.canvas.style.height = '';
    this.scale.refresh();
  }

  /** Ajusta a ampliação à janela, sem sair do lugar que o jogador está olhando. */
  private layout(): void {
    // Mudar a resolução chama esta função de novo, já com o tamanho certo.
    if (this.fitResolution()) return;
    const { width, height } = this.scale;
    this.zooms = isoZooms(width, height, this.dpr);
    this.zoomTarget = Phaser.Math.Clamp(this.chosenZoom ?? (this.opensFar ? this.zooms.min : this.zooms.start), this.zooms.min, this.zooms.max);
    this.applyZoom(this.zoomTarget);
  }

  private zoomTo(level: number, anchor: { x: number; y: number }): void {
    const next = Phaser.Math.Clamp(level, this.zooms.min, this.zooms.max);
    if (next === this.zoomTarget) return;
    this.zoomTarget = this.chosenZoom = next;
    this.zoomAnchor = anchor;
    this.emitZoom();
  }

  /** Leva o zoom até o nível escolhido em cerca de um quarto de segundo, como no mapa-múndi. */
  private stepZoom(dt: number): void {
    const { zoom, width, height } = this.cameras.main;
    if (zoom === this.zoomTarget) return;
    let next = zoom * Math.pow(this.zoomTarget / zoom, 1 - Math.exp(-dt * 14));
    if (Math.abs(Math.log(next / this.zoomTarget)) < 0.01) next = this.zoomTarget;
    const k = 1 / zoom - 1 / next;
    this.center.x += (this.zoomAnchor.x - width / 2) * k;
    this.center.y += (this.zoomAnchor.y - height / 2) * k;
    this.applyZoom(next);
  }

  private applyZoom(zoom: number): void {
    const cam = this.cameras.main;
    cam.setZoom(zoom);
    this.scrollTo(this.center.x - cam.width / 2, this.center.y - cam.height / 2);
    for (const v of this.views.values()) v.label.setScale(this.dpr / zoom);
    this.updateGround();
    this.emitZoom();
  }

  /** Conta à barra de zoom do HUD onde o zoom está. */
  private emitZoom(): void {
    const { min, max } = this.zooms;
    const pos = (z: number) => Phaser.Math.Clamp(Math.log(z / min) / Math.log(max / min), 0, 1);
    gameEvents.emit('world-zoom', {
      t: pos(this.cameras.main.zoom),
      minT: 0,
      levels: Array.from({ length: max - min + 1 }, (_, i) => pos(min + i)),
      level: this.zoomTarget - min,
    });
  }
}
