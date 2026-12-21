import Phaser from 'phaser';
import { gameEvents } from '../events';
import { TILE_PX, paintTerrain } from '../world/paint';
import { cityAt, getActiveSession, type WorldSession } from '../world/session';
import { ROAD_SPEED, TERRAINS, type Terrain } from '../world/terrain';
import { CITIES, REGIONS, idx, inBounds } from '../world/worldMap';

const ZOOMS = [0.25, 0.5, 1, 2, 3, 4];
const DEFAULT_ZOOM = 2;
const TERRAIN_KEY = 'world-terrain';
const FOG_KEY = 'world-fog';
/** Movimento do cursor (px) a partir do qual um clique vira arrasto. */
const DRAG_THRESHOLD = 6;

const REFUSALS: Record<string, string> = {
  bloqueada: 'Essa região ainda está fechada. Procure uma passagem por alguma cidade da fronteira.',
  intransitavel: 'A caravana não consegue passar por aí.',
  'sem-caminho': 'Não há caminho até lá.',
};

const center = (t: number) => (t + 0.5) * TILE_PX;

/** Mapa-múndi visto de cima: terreno, névoa, cidades e a caravana. */
export class WorldScene extends Phaser.Scene {
  private session!: WorldSession;
  private fogTexture!: Phaser.Textures.CanvasTexture;
  private borders!: Phaser.GameObjects.Graphics;
  private pathGfx!: Phaser.GameObjects.Graphics;
  private hoverGfx!: Phaser.GameObjects.Graphics;
  private caravan!: Phaser.GameObjects.Sprite;
  private cityMarkers: { id: string; x: number; y: number; obj: Phaser.GameObjects.Container }[] = [];
  private zoomIndex = ZOOMS.indexOf(DEFAULT_ZOOM);
  private follow = true;
  private fogVersion = -1;
  private hoverTile: [number, number] | null = null;
  private drag: { x: number; y: number; scrollX: number; scrollY: number; moved: boolean } | null = null;

  constructor() {
    super('World');
  }

  create(): void {
    const session = getActiveSession();
    if (!session) return;
    this.session = session;
    this.zoomIndex = ZOOMS.indexOf(DEFAULT_ZOOM);
    this.follow = true;
    this.fogVersion = -1;
    this.hoverTile = null;
    const map = session.map;
    const worldW = map.width * TILE_PX;
    const worldH = map.height * TILE_PX;
    this.cameras.main.setBackgroundColor('#1a0f0a');

    // O terreno não muda: é pintado uma vez e reaproveitado entre partidas.
    if (!this.textures.exists(TERRAIN_KEY)) this.textures.addCanvas(TERRAIN_KEY, paintTerrain(map));
    this.add.image(0, 0, TERRAIN_KEY).setOrigin(0);

    this.borders = this.add.graphics();
    this.cityMarkers = CITIES.map((c) => ({ id: c.id, x: c.x, y: c.y, obj: this.makeCity(c.name, c.kind) }));

    if (this.textures.exists(FOG_KEY)) this.textures.remove(FOG_KEY);
    this.fogTexture = this.textures.createCanvas(FOG_KEY, map.width, map.height)!;
    this.add.image(0, 0, FOG_KEY).setOrigin(0).setScale(TILE_PX);
    // Cidades ficam acima da névoa (só aparecem as já descobertas).
    for (const m of this.cityMarkers) m.obj.setDepth(1);

    this.pathGfx = this.add.graphics().setDepth(2);
    this.hoverGfx = this.add.graphics().setDepth(2);
    this.caravan = this.add.sprite(0, 0, 'camelo-andando-leste-0').setOrigin(0.5, 0.8).setDepth(3);

    const cam = this.cameras.main;
    cam.setBounds(-worldW * 0.25, -worldH * 0.25, worldW * 1.5, worldH * 1.5);
    cam.setZoom(ZOOMS[this.zoomIndex]);
    this.centerOnCaravan();

    this.setupInput();
    const offCenter = gameEvents.on('world-center', () => {
      this.follow = true;
      this.centerOnCaravan();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offCenter();
      gameEvents.emit('world-hover', null);
    });
    this.refreshFog();
  }

  update(_time: number, delta: number): void {
    if (!this.session) return;
    this.session.tick(Math.min(delta, 100) / 1000);
    if (this.session.fogVersion !== this.fogVersion) this.refreshFog();

    const { x, y } = this.session.world;
    this.caravan.setPosition(center(x), center(y));
    const a = this.session.activity;
    if (a.kind === 'travel') {
      if (!this.caravan.anims.isPlaying) this.caravan.play('camelo-andando-leste');
      const [nx] = a.path.tiles[Math.min(a.seg + 1, a.path.tiles.length - 1)];
      if (Math.abs(nx - x) > 0.01) this.caravan.setFlipX(nx < x);
      if (this.follow) this.centerOnCaravan();
    } else if (this.caravan.anims.isPlaying) {
      this.caravan.stop();
      this.caravan.setTexture('camelo-andando-leste-0');
    }
    this.drawPath();
    this.applyScreenScale();
  }

  /** Marcadores e nomes ficam do mesmo tamanho na tela, qualquer que seja o zoom. */
  private applyScreenScale(): void {
    const inv = 1 / this.cameras.main.zoom;
    this.caravan.setScale(0.45 * inv);
    for (const m of this.cityMarkers) m.obj.setScale(inv);
  }

  private centerOnCaravan(): void {
    this.cameras.main.centerOn(center(this.session.world.x), center(this.session.world.y));
  }

  private makeCity(name: string, kind: 'cidade' | 'vila'): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    const dark = 0x2a1a14;
    const houses: [number, number, number, number, number][] =
      kind === 'cidade'
        ? [
            [-9, -6, 7, 6, 0xc46a3a],
            [-1, -9, 8, 9, 0xa8a49a],
            [7, -4, 5, 5, 0x8c3f22],
            [-6, 1, 6, 5, 0xc9b48a],
            [2, 2, 7, 5, 0xc46a3a],
          ]
        : [
            [-6, -4, 6, 5, 0xc9b48a],
            [1, -6, 6, 7, 0xc46a3a],
          ];
    // Sombra no chão, para baixo à direita.
    g.fillStyle(dark, 0.35);
    g.fillEllipse(2, 6, kind === 'cidade' ? 26 : 18, 8);
    for (const [x, y, w, h, color] of houses) {
      g.fillStyle(dark, 1);
      g.fillRect(x - 1, y - 1, w + 2, h + 2);
      g.fillStyle(color, 1);
      g.fillRect(x, y, w, h);
      g.fillStyle(0xffffff, 0.18);
      g.fillRect(x, y, w, 1);
    }
    const label = this.add
      .text(0, kind === 'cidade' ? 10 : 7, name, {
        fontFamily: 'Georgia, serif',
        fontSize: kind === 'cidade' ? '14px' : '12px',
        color: '#f3d9a4',
        stroke: '#2a1a14',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0)
      .setResolution(2);
    return this.add.container(0, 0, [g, label]);
  }

  /** Redesenha névoa, fronteiras fechadas e cidades descobertas. */
  private refreshFog(): void {
    const s = this.session;
    const map = s.map;
    this.fogVersion = s.fogVersion;
    const ctx = this.fogTexture.getContext();
    const img = ctx.createImageData(map.width, map.height);
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const o = (y * map.width + x) * 4;
        let alpha = 0;
        if (!s.fog.isExplored(x, y)) {
          const nearSeen =
            s.fog.isExplored(x - 1, y) ||
            s.fog.isExplored(x + 1, y) ||
            s.fog.isExplored(x, y - 1) ||
            s.fog.isExplored(x, y + 1);
          alpha = nearSeen ? 190 : 248;
        } else if (!s.isUnlocked(map.region[idx(x, y)])) {
          alpha = 130;
        }
        img.data[o] = 26;
        img.data[o + 1] = 15;
        img.data[o + 2] = 10;
        img.data[o + 3] = alpha;
      }
    }
    ctx.putImageData(img, 0, 0);
    this.fogTexture.refresh();

    // Fronteira tracejada entre regiões abertas e fechadas, só onde já foi visto.
    const g = this.borders.clear();
    g.lineStyle(2, 0xc46a3a, 0.9);
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const r = map.region[idx(x, y)];
        for (const [dx, dy] of [
          [1, 0],
          [0, 1],
        ]) {
          const nx = x + dx;
          const ny = y + dy;
          if (!inBounds(nx, ny)) continue;
          const nr = map.region[idx(nx, ny)];
          if (nr === r || s.isUnlocked(r) === s.isUnlocked(nr)) continue;
          if (!s.fog.isExplored(x, y) && !s.fog.isExplored(nx, ny)) continue;
          if ((x + y) % 2) continue;
          if (dx) g.lineBetween(nx * TILE_PX, y * TILE_PX, nx * TILE_PX, (y + 1) * TILE_PX);
          else g.lineBetween(x * TILE_PX, ny * TILE_PX, (x + 1) * TILE_PX, ny * TILE_PX);
        }
      }
    }

    for (const m of this.cityMarkers) {
      m.obj.setPosition(center(m.x), center(m.y));
      m.obj.setVisible(s.fog.isExplored(m.x, m.y));
    }
  }

  private drawPath(): void {
    const g = this.pathGfx.clear();
    const a = this.session.activity;
    if (a.kind !== 'travel') return;
    const zoom = this.cameras.main.zoom;
    const tiles = a.path.tiles;
    const step = Math.max(1, Math.round(2 / zoom));
    g.fillStyle(0x2a1a14, 0.9);
    for (let i = a.seg + 1; i < tiles.length - 1; i += step) {
      g.fillCircle(center(tiles[i][0]), center(tiles[i][1]), 2.2 / zoom);
    }
    g.fillStyle(0xf3d9a4, 1);
    for (let i = a.seg + 1; i < tiles.length - 1; i += step) {
      g.fillCircle(center(tiles[i][0]), center(tiles[i][1]), 1.3 / zoom);
    }
    // Destino: um X.
    const [tx, ty] = tiles[tiles.length - 1];
    const cx = center(tx);
    const cy = center(ty);
    const r = 5 / zoom;
    for (const [width, color] of [
      [3, 0x2a1a14],
      [1.5, 0xc46a3a],
    ]) {
      g.lineStyle(width / zoom, color, 1);
      g.lineBetween(cx - r, cy - r, cx + r, cy + r);
      g.lineBetween(cx - r, cy + r, cx + r, cy - r);
    }
  }

  private tileAt(pointer: Phaser.Input.Pointer): [number, number] {
    const p = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    return [Math.floor(p.x / TILE_PX), Math.floor(p.y / TILE_PX)];
  }

  private setupInput(): void {
    const cam = this.cameras.main;
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      this.drag = { x: p.x, y: p.y, scrollX: cam.scrollX, scrollY: cam.scrollY, moved: false };
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (this.drag && p.isDown) {
        const dx = p.x - this.drag.x;
        const dy = p.y - this.drag.y;
        if (!this.drag.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
          this.drag.moved = true;
          this.follow = false;
        }
        if (this.drag.moved) cam.setScroll(this.drag.scrollX - dx / cam.zoom, this.drag.scrollY - dy / cam.zoom);
      }
      this.updateHover(p);
    });
    this.input.on(Phaser.Input.Events.POINTER_UP, (p: Phaser.Input.Pointer) => {
      const wasDrag = this.drag?.moved;
      this.drag = null;
      if (!wasDrag && p.button === 0) this.clickTile(...this.tileAt(p));
    });
    this.input.on(Phaser.Input.Events.GAME_OUT, () => {
      this.hoverGfx.clear();
      this.hoverTile = null;
      gameEvents.emit('world-hover', null);
    });
    this.input.on(
      Phaser.Input.Events.POINTER_WHEEL,
      (p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
        const next = Phaser.Math.Clamp(this.zoomIndex + (dy > 0 ? -1 : 1), 0, ZOOMS.length - 1);
        if (next === this.zoomIndex) return;
        // Mantém fixo o ponto sob o cursor.
        const before = cam.getWorldPoint(p.x, p.y);
        this.zoomIndex = next;
        cam.setZoom(ZOOMS[next]);
        cam.preRender();
        const after = cam.getWorldPoint(p.x, p.y);
        cam.setScroll(cam.scrollX + before.x - after.x, cam.scrollY + before.y - after.y);
        this.hoverTile = null;
        this.updateHover(p);
      },
    );
  }

  private updateHover(p: Phaser.Input.Pointer): void {
    const [x, y] = this.tileAt(p);
    if (this.hoverTile && this.hoverTile[0] === x && this.hoverTile[1] === y) return;
    this.hoverTile = [x, y];
    const g = this.hoverGfx.clear();
    if (!inBounds(x, y)) {
      gameEvents.emit('world-hover', null);
      return;
    }
    const s = this.session;
    const map = s.map;
    const i = idx(x, y);
    const explored = s.fog.isExplored(x, y);
    const info = TERRAINS[map.terrain[i] as Terrain];
    const region = map.region[i];
    const city = explored ? cityAt(x, y) : undefined;
    g.lineStyle(1 / this.cameras.main.zoom, 0xf3d9a4, 0.8);
    g.strokeRect(x * TILE_PX, y * TILE_PX, TILE_PX, TILE_PX);
    gameEvents.emit('world-hover', {
      terrain: explored ? (map.road[i] ? 'Estrada' : info.name) : 'Desconhecido',
      speed: map.road[i] ? ROAD_SPEED : info.speed,
      region: REGIONS[region].name,
      locked: !s.isUnlocked(region),
      explored,
      city: city?.name ?? null,
    });
  }

  private clickTile(x: number, y: number): void {
    if (this.session.devTeleport) {
      this.session.teleport(x, y);
      return;
    }
    // Clicar perto de uma cidade conhecida vai direto para ela.
    const city = cityAt(x, y) ?? CITIES.find((c) => Math.hypot(c.x - x, c.y - y) <= 2.5);
    if (city && this.session.fog.isExplored(city.x, city.y)) {
      x = city.x;
      y = city.y;
    }
    const result = this.session.travelTo(x, y);
    if (result.ok) this.follow = true;
    else if (result.reason !== 'aqui') this.session.say(REFUSALS[result.reason]);
  }
}
