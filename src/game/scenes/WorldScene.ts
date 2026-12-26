import Phaser from 'phaser';
import { pixelShadowTexture } from './drawing';
import { gameEvents } from '../events';
import { CHUNK_TILES, TILE_PX, paintArea } from '../world/paint';
import { START_EQUIPMENT } from '../items/items';
import { sharedCharacterSprites, type CharacterSprites, type Direction8 } from '../characters/sprites';
import { TRANSPORT_SHEETS, headingOf, leadTransport, transportFps, transportFrame, transportKey } from '../items/transportSprites';
import type { TransportId } from '../items/transports';
import { smoothPoints, smoothPosition, type Path } from '../world/pathfinding';
import { SIGNAL_KINDS, type SeenSignal } from '../world/signals';
import { TOO_HEAVY, cityAt, getActiveSession, type WorldSession } from '../world/session';
import { bearing, compassPoint } from '../world/bearing';
import { ICON_MIN_ZOOM, ICON_SIZE, ICON_TIER_SIZE, ensureSettlementIcons, iconKey, iconVariant } from '../world/settlementIcons';
import { FACTION_COLORS, REGIONS, SETTLEMENT_LABELS, idx, inBounds, type Settlement, type SettlementType } from '../world/worldMap';

const ZOOMS = [0.125, 0.25, 0.5, 1, 2, 3, 4];
/** Quanto os ícones crescem com o zoom acima de 1x (1 = junto com o mapa; 4x de zoom dá ~2,8x). */
const ICON_ZOOM_GROWTH = 0.75;
/** Quanto os ícones encolhem ao afastar abaixo de 1x (0,25x dá ~0,66; 0,125x dá ~0,54). */
const ICON_ZOOM_SHRINK = 0.3;
/**
 * Escala dos ícones (e dos sinais) na tela para um zoom: menores ao afastar, maiores ao
 * aproximar. É contínua, então o tamanho muda suave durante a animação do zoom.
 */
const iconZoomFactor = (zoom: number) => zoom ** (zoom < 1 ? ICON_ZOOM_SHRINK : ICON_ZOOM_GROWTH);
const DEFAULT_ZOOM = 1;
/** Abaixo deste zoom o terreno vem da versão reduzida; acima, dos blocos detalhados. */
const CHUNK_MIN_ZOOM = 0.5;
/** Cor dos pontos das localidades longe demais para o ícone, fora da visão política. */
const DOT_COLOR = 0x1a1210;
/** Abaixo deste zoom só cidades e fortes médios mostram o nome. */
const LABEL_MIN_ZOOM = 0.5;
const OVERVIEW_KEY = 'world-overview';
const OVERVIEW_PX = 1;
const FOG_KEY = 'world-fog';
/** Raio, em casas, do degradê na borda da névoa. */
const FOG_SOFT = 3;
/** Escurecimento (0 a 255) do que já foi descoberto mas está fora do raio de visão da caravana. */
const OUT_OF_SIGHT = 100;
/** Tamanho na tela (px) dos sinais vistos de longe, com intensidade máxima. */
const SIGNAL_PX = { luz: 64, fumaca: 88 } as const;
/** Menor raio desenhado do círculo de visão, em casas. */
const MIN_SIGHT_DRAW = 0.6;
/** Tamanho da imagem do raio de visão, em múltiplos do raio (inclui o degradê da borda). */
const SIGHT_OUTER = 1.4;
/** Blocos desenhados por quadro, para não travar a tela. */
const CHUNKS_PER_FRAME = 2;
/** Quantos blocos ficam guardados antes de descartar os mais distantes. */
const CHUNK_CACHE = 220;
/** Movimento do cursor (px) a partir do qual um clique vira arrasto. */
const DRAG_THRESHOLD = 6;

/** O jogador andando, quando a caravana não tem transporte. */
const WALKER_KEY = 'mundo-jogador';
const WALKER_FPS = 8;
/** Direções a partir do leste, no sentido horário (y cresce para baixo). */
const COMPASS: Direction8[] = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];

const REFUSALS: Record<string, string> = {
  intransitavel: 'A caravana não consegue passar por aí.',
  'sem-caminho': 'Não há caminho até lá.',
  peso: TOO_HEAVY,
};

const center = (t: number) => (t + 0.5) * TILE_PX;

interface Marker {
  place: Settlement;
  icon: Phaser.GameObjects.Image;
  /** Ponto na cor da facção, mostrado quando o zoom é pequeno demais para o ícone. */
  dot: Phaser.GameObjects.Arc;
  label: Phaser.GameObjects.Text;
  important: boolean;
  /** Tamanho do ícone na tela, conforme o tier do tipo atual. */
  size: number;
  /** Tipo atual (do save). */
  type: SettlementType;
  /** Já descoberta pela névoa. */
  known: boolean;
}

/** Mapa-múndi visto de cima: terreno, névoa, localidades e a caravana. */
export class WorldScene extends Phaser.Scene {
  private session!: WorldSession;
  private fogTexture!: Phaser.Textures.CanvasTexture;
  /** Casa da caravana usada no último desenho da névoa (para o raio de visão). */
  /** Posição contínua da caravana usada para o raio de visão. */
  private sightPos: [number, number] = [-999, -999];
  /** Raio de visão usado no último desenho (muda com o dia, a noite e a lua). */
  private sightRadius = 0;
  /** Desenhos dos sinais vistos de longe, por id do sinal. */
  private signalImages = new Map<string, Phaser.GameObjects.Image>();
  /** Escuridão da noite sobre o mapa; fica abaixo dos sinais, para as luzes brilharem no escuro. */
  private nightLayer!: Phaser.GameObjects.Rectangle;
  /** Sinais avistados no último quadro, para o texto ao passar o mouse. */
  private seen: SeenSignal[] = [];
  /** Camada que escurece o que está fora do raio de visão; anda junto com a caravana. */
  private sightImage!: Phaser.GameObjects.Image;
  private sightFrame!: Phaser.GameObjects.Graphics;
  /** Visão política: territórios pintados com a cor da facção, e o nome de cada uma. */
  private political!: Phaser.GameObjects.Image;
  private politicalLabels: Phaser.GameObjects.Text[] = [];
  private fogImage!: ImageData;
  private chunks = new Map<string, Phaser.GameObjects.Image>();
  private pathGfx!: Phaser.GameObjects.Graphics;
  private hoverGfx!: Phaser.GameObjects.Graphics;
  private caravan!: Phaser.GameObjects.Sprite;
  private caravanShadow!: Phaser.GameObjects.Image;
  /** Carroça atrelada ao animal da frente, e a sombra dela. */
  private cart!: Phaser.GameObjects.Image;
  private cartShadow!: Phaser.GameObjects.Image;
  private heading = 0;
  private walkTime = 0;
  private walker: { sprites: CharacterSprites; dir: Direction8; time: number; drawn: string } | null = null;
  private markers: Marker[] = [];
  private zoomIndex = ZOOMS.indexOf(DEFAULT_ZOOM);
  /**
   * Zoom suave: a câmera vai até zoomTarget aos poucos, mantendo parado o ponto do mapa
   * que estava sob o cursor (zoomAnchor, em pixels da tela).
   */
  private zoomTarget = 1;
  private zoomAnchor: { x: number; y: number } | null = null;
  private follow = true;
  /** Bússola em volta da caravana, apontando para o cursor (some quando o cursor sai do mapa). */
  private compassGfx!: Phaser.GameObjects.Graphics;
  private compassText!: Phaser.GameObjects.Text;
  private pointerIn = false;
  /** Números das paradas do plano de viagem (reaproveitados a cada quadro). */
  private stopLabels: Phaser.GameObjects.Text[] = [];
  private fogVersion = -1;
  private settlementsVersion = -1;
  private hoverTile: [number, number] | null = null;
  private drag: { x: number; y: number; scrollX: number; scrollY: number; moved: boolean } | null = null;

  constructor() {
    super('World');
  }

  create(): void {
    const session = getActiveSession();
    if (!session) return;
    this.session = session;
    // Só em desenvolvimento: permite inspecionar a cena pelo console (window.__cena).
    if (import.meta.env.DEV) (globalThis as { __cena?: WorldScene }).__cena = this;
    this.zoomIndex = ZOOMS.indexOf(DEFAULT_ZOOM);
    this.follow = true;
    this.fogVersion = -1;
    this.settlementsVersion = -1;
    this.hoverTile = null;
    this.chunks = new Map();
    const map = session.map;
    const worldW = map.width * TILE_PX;
    const worldH = map.height * TILE_PX;
    this.cameras.main.setBackgroundColor('#1a0f0a');

    // Versão reduzida do mundo inteiro: aparece de longe e por baixo dos blocos ainda não desenhados.
    if (!this.textures.exists(OVERVIEW_KEY)) {
      this.textures.addCanvas(OVERVIEW_KEY, paintArea(map, 0, 0, map.width, map.height, OVERVIEW_PX));
    }
    this.add.image(0, 0, OVERVIEW_KEY).setOrigin(0).setScale(TILE_PX / OVERVIEW_PX).setDepth(0);

    if (this.textures.exists(FOG_KEY)) this.textures.remove(FOG_KEY);
    this.fogTexture = this.textures.createCanvas(FOG_KEY, map.width, map.height)!;
    this.fogImage = this.fogTexture.getContext().createImageData(map.width, map.height);
    // Filtro suave: a borda da névoa vira um degradê em vez de degraus de pixel.
    this.fogTexture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.add.image(0, 0, FOG_KEY).setOrigin(0).setScale(TILE_PX).setDepth(2);
    this.buildSight();
    this.buildSignalTextures();
    this.nightLayer = this.add
      .rectangle(0, 0, this.session.map.width * TILE_PX, this.session.map.height * TILE_PX, 0x1c1030, 0)
      .setOrigin(0, 0)
      .setDepth(3.1);
    this.buildPolitical();

    ensureSettlementIcons(this);
    this.markers = map.settlements.map((place) => this.makeMarker(place));

    this.pathGfx = this.add.graphics().setDepth(4);
    this.hoverGfx = this.add.graphics().setDepth(4);
    this.compassGfx = this.add.graphics().setDepth(6);
    this.compassText = this.add
      .text(0, 0, '', {
        fontFamily: "'Jersey 10', Georgia, serif",
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffd27a',
        stroke: '#2a1a14',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(6)
      .setVisible(false);
    this.caravanShadow = this.add.image(0, 0, pixelShadowTexture(this, 64, 14)).setDepth(4.9);
    this.caravan = this.add.sprite(0, 0, transportKey('camelo')).setOrigin(0.5, 0.8).setDepth(5);
    this.cartShadow = this.add.image(0, 0, pixelShadowTexture(this, 64, 14)).setDepth(4.9);
    this.cart = this.add.image(0, 0, transportKey('carroca-media')).setDepth(5);
    this.heading = 0;
    this.walkTime = 0;
    this.walker = null;
    // Até as folhas do personagem carregarem, ninguém aparece no lugar do camelo.
    if (!leadTransport(session.transports)) this.caravan.setVisible(false);
    void this.loadWalker();

    const cam = this.cameras.main;
    // A câmera nunca mostra nada fora do mapa.
    cam.setBounds(0, 0, worldW, worldH);
    cam.setZoom(this.zoomAt(this.zoomIndex));
    this.zoomTarget = cam.zoom;
    this.centerOnCaravan();
    // Se a janela crescer, o zoom mínimo sobe; só corrige o zoom, sem mexer na posição da câmera
    // (o evento pode vir várias vezes seguidas e recentralizar travaria o arrasto).
    const onResize = () => {
      // Dormindo, o canvas está na resolução do acampamento ou da localidade: ajusta ao acordar.
      if (this.sys.isSleeping()) return;
      const zoom = this.zoomAt(this.zoomIndex);
      this.zoomTarget = zoom;
      if (zoom > cam.zoom) cam.setZoom(zoom);
      this.emitZoom();
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);
    this.events.on(Phaser.Scenes.Events.WAKE, onResize);

    this.setupInput();
    const offZoom = gameEvents.on('world-zoom-to', (req) => {
      if (this.sys.isSleeping()) return;
      const middle = { x: cam.width / 2, y: cam.height / 2 };
      this.zoomTo('step' in req ? this.zoomIndex + req.step : req.level, middle);
    });
    const offAsk = gameEvents.on('world-zoom-ask', () => !this.sys.isSleeping() && this.emitZoom());
    this.emitZoom();
    const offPolitical = gameEvents.on('world-political', (on) => this.setPolitical(on));
    const offCenter = gameEvents.on('world-center', () => {
      this.follow = true;
      this.centerOnCaravan();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
      this.events.off(Phaser.Scenes.Events.WAKE, onResize);
      offCenter();
      offPolitical();
      offZoom();
      offAsk();
      gameEvents.emit('world-hover', null);
      for (const key of this.chunks.keys()) this.textures.remove(key);
      this.chunks.clear();
    });
    session.fog.markAllDirty();
    this.refreshFog();
  }

  update(_time: number, delta: number): void {
    if (!this.session) return;
    const travelling = this.session.activity.kind === 'travel';
    this.session.tick(Math.min(delta, 100) / 1000);
    // Chegou ao fim da viagem numa localidade: entra nela.
    if (travelling && this.session.activity.kind === 'idle' && this.session.cityHere) {
      gameEvents.emit('town-enter');
      return;
    }
    this.stepZoom(Math.min(delta, 100) / 1000);
    if (this.session.fogVersion !== this.fogVersion) this.refreshFog();
    if (this.session.settlementsVersion !== this.settlementsVersion) this.refreshIcons();
    if (this.political.visible) {
      // Os nomes das facções ficam sempre do mesmo tamanho na tela.
      for (const t of this.politicalLabels) t.setScale(1 / this.cameras.main.zoom);
    }

    const { x, y } = this.session.world;
    this.updateSight(x, y);
    this.updateSignals(_time);
    const a = this.session.activity;
    // Parada numa localidade, a caravana fica ao lado do ícone em vez de cobri-lo.
    const here = a.kind !== 'travel' ? this.session.cityHere : undefined;
    // A distância acompanha o tamanho do ícone na tela, que muda com o zoom (iconZoomFactor).
    const zoom = this.cameras.main.zoom;
    // Longe demais para o ícone, o lugar vira um ponto (raio tamanho/8) e a caravana fica na borda dele.
    let beside = 0;
    if (here) {
      const type = this.session.settlementType(here);
      const size = ICON_TIER_SIZE[type];
      beside = (zoom >= ICON_MIN_ZOOM[type] ? size * 0.35 * iconZoomFactor(zoom) : size / 8) / zoom;
    }
    this.caravan.setPosition(center(x) + beside, center(y) + beside * 0.3);
    // A sombra fica sob os pés, um pouco para baixo e à direita.
    const s = this.caravan.scaleX;
    this.caravanShadow.setPosition(this.caravan.x + 4 * s, this.caravan.y + 1 * s);
    const leader = leadTransport(this.session.transports);
    if (leader) this.updateTransport(leader, delta);
    else {
      this.cart.setVisible(false);
      this.cartShadow.setVisible(false);
      this.updateWalker(delta);
    }
    if (a.kind === 'travel' && this.follow) this.centerOnCaravan();
    this.updateChunks();
    this.drawPath();
    this.applyScreenScale();
    this.drawCompass();
  }

  /** O transporte que vai na frente, virado para onde a viagem vai, com a carroça atrás. */
  private updateTransport({ lead, cart }: { lead: TransportId; cart?: TransportId }, delta: number): void {
    // Ao perder o transporte, o jogador é desenhado de novo.
    if (this.walker) this.walker.drawn = '';
    const a = this.session.activity;
    if (a.kind === 'travel') {
      // A direção vem da reta do trecho, não do degrau da grade: assim ela não vira à toa.
      const [nx, ny] = smoothPosition(a.path, Math.min(a.seg + 1, a.path.tiles.length - 1), 0);
      const { x, y } = this.session.world;
      if (Math.hypot(nx - x, ny - y) > 0.01) this.heading = headingOf(nx - x, ny - y);
      if (!this.session.paused) this.walkTime += (delta / 1000) * this.session.speed;
    } else this.walkTime = 0;
    const put = (image: Phaser.GameObjects.Image, shadow: Phaser.GameObjects.Image, id: TransportId, x: number, y: number) => {
      const { foot, height, length } = TRANSPORT_SHEETS[id];
      const anim = a.kind === 'travel' ? 'andando' : 'parado';
      const { frame, flip } = transportFrame(id, this.heading, anim, Math.floor(this.walkTime * transportFps.andando));
      image.setTexture(transportKey(id), frame).setFlipX(flip).setOrigin(0.5, foot / height).setPosition(x, y).setVisible(true);
      const s = this.caravan.scaleX;
      shadow.setTexture(pixelShadowTexture(this, Math.round(length * 0.8), Math.round(length * 0.24))).setPosition(x + 2 * s, y).setVisible(true);
    };
    const { y } = this.caravan;
    const gap = cart ? ((TRANSPORT_SHEETS[lead].length + TRANSPORT_SHEETS[cart].length) / 2 - 14) * this.caravan.scaleX : 0;
    // Parada numa localidade, abre espaço para a carroça não cobrir o ícone.
    if (a.kind !== 'travel' && this.session.cityHere) this.heading = 0;
    const x = this.caravan.x + (a.kind !== 'travel' && this.session.cityHere ? gap : 0);
    put(this.caravan, this.caravanShadow, lead, x, y);
    this.cart.setVisible(!!cart);
    this.cartShadow.setVisible(!!cart);
    if (!cart) return;
    const angle = (this.heading * Math.PI) / 4;
    // Na vista de cima inclinada, o que vai para o norte ou para o sul encurta.
    const dy = -Math.sin(angle) * gap * 0.7;
    put(this.cart, this.cartShadow, cart, x - Math.cos(angle) * gap, y + dy);
    this.cart.setDepth(dy > 0.5 ? 5.01 : 4.99);
  }

  private async loadWalker(): Promise<void> {
    try {
      const sprites = await sharedCharacterSprites();
      if (this.sys.isActive()) this.walker = { sprites, dir: 'south', time: 0, drawn: '' };
    } catch {
      // Sem as folhas, fica o camelo: melhor do que uma caravana invisível.
      if (this.sys.isActive()) this.caravan.setVisible(true);
    }
  }

  /** Sem transporte, a caravana no mapa é o próprio jogador, andando para onde a viagem vai. */
  private updateWalker(delta: number): void {
    const w = this.walker;
    if (!w) return;
    const { path, seg } = this.session.activity.kind === 'travel' ? this.session.activity : { path: null, seg: 0 };
    if (path) {
      const [nx, ny] = smoothPosition(path, Math.min(seg + 1, path.tiles.length - 1), 0);
      const { x, y } = this.session.world;
      if (Math.hypot(nx - x, ny - y) > 0.01) w.dir = COMPASS[(Math.round(Math.atan2(ny - y, nx - x) / (Math.PI / 4)) + 8) % 8];
      if (!this.session.paused) w.time += (delta / 1000) * this.session.speed;
    }
    const { appearance: look, equipment = START_EQUIPMENT } = this.session.members[0];
    // Peça sem caminhada do PixelLab: aparece com ela, mas sem mexer as pernas.
    const walking = !!path && !w.sprites.isStill(look, equipment);
    const anim = w.sprites.pose(look.body, walking ? 'andando' : 'parado', equipment);
    const info = w.sprites.animation(look.body, anim);
    const frame = walking ? Math.floor(w.time * WALKER_FPS) % info.frames : 0;
    const drawn = `${anim}-${w.dir}-${frame}-${Object.values(equipment).join()}-${w.sprites.revision}`;
    if (drawn === w.drawn) return;
    const first = !w.drawn;
    w.drawn = drawn;
    if (first && this.textures.exists(WALKER_KEY)) this.textures.remove(WALKER_KEY);
    const tex = first
      ? this.textures.createCanvas(WALKER_KEY, info.frameWidth, info.frameHeight)!
      : (this.textures.get(WALKER_KEY) as Phaser.Textures.CanvasTexture);
    const foot = info.footY ?? info.frameHeight;
    tex.context.clearRect(0, 0, info.frameWidth, info.frameHeight);
    w.sprites.draw(tex.context, look, anim, w.dir, frame, info.frameWidth / 2, foot, 1, equipment);
    tex.refresh();
    if (first) {
      this.caravan.setTexture(WALKER_KEY).setFlipX(false).setVisible(true);
      this.caravanShadow.setTexture(pixelShadowTexture(this, 26, 10));
    }
    this.caravan.setOrigin(0.5, foot / info.frameHeight);
  }

  /**
   * Bússola: uma seta de latão saindo da caravana na direção do cursor, com a linha
   * tracejada até ele e o ângulo em graus (0 = norte, sentido horário). O tamanho fica
   * igual na tela em qualquer zoom.
   */
  private drawCompass(): void {
    const g = this.compassGfx.clear();
    const p = this.input.activePointer;
    const cam = this.cameras.main;
    if (!this.pointerIn || this.drag?.moved) {
      this.compassText.setVisible(false);
      return;
    }
    const inv = 1 / cam.zoom;
    // Centro do desenho da caravana (a origem do sprite fica nos pés).
    const mid = this.caravan.getCenter();
    const cx = mid.x;
    const cy = mid.y;
    const w = cam.getWorldPoint(p.x, p.y);
    const dist = Math.hypot(w.x - cx, w.y - cy) * cam.zoom;
    const R = 34; // distância da seta até a caravana, em pixels da tela
    if (dist < R * 0.6) {
      this.compassText.setVisible(false);
      return;
    }
    const deg = bearing(cx, cy, w.x, w.y);
    // Direção exata até o cursor; o ângulo arredondado serve só para o texto (de longe,
    // 1 grau de erro já desviava a linha para longe do destino).
    const ux = (w.x - cx) / Math.hypot(w.x - cx, w.y - cy);
    const uy = (w.y - cy) / Math.hypot(w.x - cx, w.y - cy);
    const r = R * inv;

    // Linha tracejada da borda do anel até o cursor.
    const dash = 6 * inv;
    const from = r + 4 * inv;
    const to = dist * inv;
    g.lineStyle(2 * inv, 0xffd27a, 0.55);
    for (let d = from; d < to; d += dash * 2) {
      const e = Math.min(d + dash, to);
      g.lineBetween(cx + ux * d, cy + uy * d, cx + ux * e, cy + uy * e);
    }

    // Seta: triângulo de latão apontando para o cursor.
    const tip = r + 12 * inv;
    const base = r - 2 * inv;
    const half = 6 * inv;
    const px = -uy;
    const py = ux;
    const tri = [
      cx + ux * tip, cy + uy * tip,
      cx + ux * base + px * half, cy + uy * base + py * half,
      cx + ux * base - px * half, cy + uy * base - py * half,
    ];
    g.fillStyle(0x2a1a14, 0.9).fillTriangle(
      tri[0] + ux * inv, tri[1] + uy * inv, tri[2] + ux * inv, tri[3] + uy * inv, tri[4] + ux * inv, tri[5] + uy * inv,
    );
    g.fillStyle(0xf2914a, 1).fillTriangle(tri[0], tri[1], tri[2], tri[3], tri[4], tri[5]);

    // Ângulo e rumo do lado de fora, na direção do cursor (fica do lado oposto se o cursor está perto).
    const lr = r + 38 * inv;
    const side = dist > R + 60 ? 1 : -1;
    this.compassText
      .setText(`${deg}° ${compassPoint(deg)}`)
      .setPosition(cx + ux * lr * side, cy + uy * lr * side)
      .setScale(inv)
      .setVisible(true);
  }

  /** Desenha os blocos de terreno que estão na tela e descarta os muito distantes. */
  private updateChunks(): void {
    const cam = this.cameras.main;
    const detailed = cam.zoom >= CHUNK_MIN_ZOOM;
    const map = this.session.map;
    const chunkPx = CHUNK_TILES * TILE_PX;
    const view = cam.worldView;
    const cx0 = Math.max(0, Math.floor(view.x / chunkPx) - 1);
    const cy0 = Math.max(0, Math.floor(view.y / chunkPx) - 1);
    const cx1 = Math.min(Math.ceil(map.width / CHUNK_TILES) - 1, Math.floor(view.right / chunkPx) + 1);
    const cy1 = Math.min(Math.ceil(map.height / CHUNK_TILES) - 1, Math.floor(view.bottom / chunkPx) + 1);

    for (const img of this.chunks.values()) img.setVisible(detailed);
    if (!detailed) return;

    // Do centro da tela para fora, para o que o jogador olha aparecer primeiro.
    const midX = (view.centerX / chunkPx) | 0;
    const midY = (view.centerY / chunkPx) | 0;
    const missing: [number, number][] = [];
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) if (!this.chunks.has(`chunk-${cx}-${cy}`)) missing.push([cx, cy]);
    }
    missing.sort((a, b) => Math.hypot(a[0] - midX, a[1] - midY) - Math.hypot(b[0] - midX, b[1] - midY));
    for (const [cx, cy] of missing.slice(0, CHUNKS_PER_FRAME)) {
      const key = `chunk-${cx}-${cy}`;
      const w = Math.min(CHUNK_TILES, map.width - cx * CHUNK_TILES);
      const h = Math.min(CHUNK_TILES, map.height - cy * CHUNK_TILES);
      this.textures.addCanvas(key, paintArea(map, cx * CHUNK_TILES, cy * CHUNK_TILES, w, h));
      this.chunks.set(key, this.add.image(cx * chunkPx, cy * chunkPx, key).setOrigin(0).setDepth(1));
    }

    if (this.chunks.size > CHUNK_CACHE) {
      for (const [key, img] of this.chunks) {
        const cx = Math.floor(img.x / chunkPx);
        const cy = Math.floor(img.y / chunkPx);
        if (cx < cx0 - 2 || cx > cx1 + 2 || cy < cy0 - 2 || cy > cy1 + 2) {
          img.destroy();
          this.textures.remove(key);
          this.chunks.delete(key);
        }
      }
    }
  }

  /** Marcadores e nomes ficam do mesmo tamanho na tela, qualquer que seja o zoom. */
  private applyScreenScale(): void {
    const zoom = this.cameras.main.zoom;
    const inv = 1 / zoom;
    // Ao afastar o zoom, a caravana encolhe junto com o mapa: nunca cresce em relação a ele.
    const caravanScale = 0.45 * Math.min(1, inv);
    this.caravan.setScale(caravanScale);
    this.caravanShadow.setScale(caravanScale);
    this.cart.setScale(caravanScale);
    this.cartShadow.setScale(caravanScale);
    // Afastando, os ícones encolhem em degraus; aproximando além de 1x, crescem junto com o
    // mapa (um pouco menos que ele), para a arte aparecer bem de perto.
    const iconScale = iconZoomFactor(zoom) * inv;
    const showAll = zoom >= LABEL_MIN_ZOOM;
    for (const m of this.markers) {
      const shown = m.known && zoom >= ICON_MIN_ZOOM[m.type];
      m.icon.setVisible(shown);
      m.label.setVisible(shown);
      // Longe demais para o ícone: um ponto na cor da facção, maior quanto maior o tier.
      m.dot.setVisible(m.known && !shown);
      if (m.dot.visible) {
        // Preto no mapa normal; na visão política, a cor da facção.
        const color = this.political.visible ? FACTION_COLORS[m.place.faction] : DOT_COLOR;
        m.dot.setRadius(m.size / 8).setFillStyle(color).setStrokeStyle(2, 0x2a1a14).setScale(inv);
      }
      if (!shown) continue;
      m.icon.setScale((iconScale * m.size) / m.icon.width);
      m.label.setScale(inv);
      m.label.setY(center(m.place.y) + (m.size / 2 - 6) * iconScale);
      m.label.setVisible(showAll || m.important);
    }
  }

  /** Menor zoom em que o mapa ainda cobre a área visível. */
  private minZoom(): number {
    const cam = this.cameras.main;
    const map = this.session.map;
    return Math.max(cam.width / (map.width * TILE_PX), cam.height / (map.height * TILE_PX));
  }

  /** Zoom de um nível, nunca abaixo do que deixa aparecer a área fora do mapa. */
  private zoomAt(index: number): number {
    return Math.max(ZOOMS[index], this.minZoom());
  }

  /** O nível mais afastado que ainda tem efeito (os anteriores dariam o mesmo zoom mínimo). */
  private firstUsefulZoom(): number {
    const min = this.minZoom();
    let i = 0;
    while (i + 1 < ZOOMS.length && ZOOMS[i + 1] <= min) i++;
    return i;
  }

  private centerOnCaravan(): void {
    this.cameras.main.centerOn(center(this.session.world.x), center(this.session.world.y));
  }

  private makeMarker(place: Settlement): Marker {
    const icon = this.add.image(center(place.x), center(place.y), iconKey(place.faction, place.type, iconVariant(place.id, place.type))).setDepth(3);
    const label = this.add
      .text(center(place.x), center(place.y), place.name, {
        fontFamily: "'Jersey 10', Georgia, serif",
        fontSize: '13px',
        color: '#f3d9a4',
        stroke: '#2a1a14',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0)
      .setResolution(2)
      .setDepth(3);
    const dot = this.add
      .circle(center(place.x), center(place.y), 1, DOT_COLOR)
      .setStrokeStyle(1.5, 0x2a1a14)
      .setDepth(3)
      .setVisible(false);
    return { place, icon, dot, label, important: false, size: ICON_TIER_SIZE[place.type], type: place.type, known: false };
  }

  /** Troca o ícone de cada localidade conforme o tipo atual (do save). */
  private refreshIcons(): void {
    this.settlementsVersion = this.session.settlementsVersion;
    for (const m of this.markers) {
      const type = this.session.settlementType(m.place);
      m.icon.setTexture(iconKey(m.place.faction, type, iconVariant(m.place.id, type)));
      m.important = type === 'cidade' || type === 'forte-medio';
      m.label.setFontSize(m.important ? 15 : 13);
      m.size = ICON_TIER_SIZE[type];
      m.type = type;
    }
    this.applyScreenScale();
  }

  /**
   * Monta a camada da visão política: uma casa por pixel, na cor da facção dona,
   * com a fronteira mais forte. Fica entre o chão e a névoa, escondida até ser ligada.
   */
  private buildPolitical(): void {
    const map = this.session.map;
    const key = 'mapa-politico';
    if (this.textures.exists(key)) this.textures.remove(key);
    const tex = this.textures.createCanvas(key, map.width, map.height)!;
    const ctx = tex.getContext();
    const img = ctx.createImageData(map.width, map.height);
    const rgb = REGIONS.map((r) => {
      const c = FACTION_COLORS[r.faction];
      return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
    });
    const at = (x: number, y: number) => (inBounds(x, y) ? map.region[idx(x, y)] : -1);
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const r = map.region[idx(x, y)];
        let border = false;
        for (let d = 1; d <= 2 && !border; d++) {
          for (const [nx, ny] of [[x - d, y], [x + d, y], [x, y - d], [x, y + d]]) {
            const n = at(nx, ny);
            if (n !== -1 && n !== r) border = true;
          }
        }
        const o = (y * map.width + x) * 4;
        const [cr, cg, cb] = rgb[r];
        const k = border ? 0.6 : 1;
        img.data[o] = cr * k;
        img.data[o + 1] = cg * k;
        img.data[o + 2] = cb * k;
        img.data[o + 3] = border ? 230 : 125;
      }
    }
    ctx.putImageData(img, 0, 0);
    tex.refresh();
    this.political = this.add.image(0, 0, key).setOrigin(0).setScale(TILE_PX).setDepth(1.5).setVisible(false);
    this.politicalLabels = REGIONS.map((r) =>
      this.add
        .text(center(r.cx), center(r.cy) - 40 * TILE_PX, r.name.toUpperCase(), {
          fontFamily: "'Jersey 10', Georgia, serif",
          fontSize: '22px',
          fontStyle: 'bold',
          color: '#fff4dc',
          stroke: '#2a1a14',
          strokeThickness: 5,
        })
        .setOrigin(0.5)
        .setDepth(2.5)
        .setVisible(false),
    );
  }

  private setPolitical(on: boolean): void {
    this.political.setVisible(on);
    for (const t of this.politicalLabels) t.setVisible(on).setScale(1 / this.cameras.main.zoom);
    this.applyScreenScale();
  }

  /** Redesenha a parte da névoa que mudou e mostra as localidades já descobertas. */
  /**
   * Raio de visão: uma imagem com um degradê radial (transparente no meio, escuro na borda)
   * centrada na caravana, e uma moldura escura cobrindo o resto do mapa. As duas andam
   * junto com a posição contínua da caravana, sem saltar de casa em casa.
   */
  private buildSight(): void {
    const key = 'raio-de-visao';
    const size = 256;
    if (this.textures.exists(key)) this.textures.remove(key);
    const tex = this.textures.createCanvas(key, size, size)!;
    const ctx = tex.getContext();
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    const a = OUT_OF_SIGHT / 255;
    // O raio inteiro vai até SIGHT_OUTER; claro até 0,8 do raio, escuro a partir de 1,3.
    const steps = 12;
    grad.addColorStop(0, 'rgba(26,15,10,0)');
    for (let i = 0; i <= steps; i++) {
      const d = 0.8 + (0.5 * i) / steps;
      const v = i / steps;
      grad.addColorStop(d / SIGHT_OUTER, `rgba(26,15,10,${(a * v * v * (3 - 2 * v)).toFixed(4)})`);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.sightImage = this.add.image(0, 0, key).setDepth(2.1);
    this.sightFrame = this.add.graphics().setDepth(2.1);
  }

  /** Texturas dos sinais: um brilho quente para luzes e uma coluna de fumaça. */
  private buildSignalTextures(): void {
    if (!this.textures.exists('sinal-luz')) {
      const t = this.textures.createCanvas('sinal-luz', 64, 64)!;
      const c = t.getContext();
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,244,200,1)');
      g.addColorStop(0.15, 'rgba(255,214,120,0.95)');
      g.addColorStop(0.45, 'rgba(255,160,60,0.35)');
      g.addColorStop(1, 'rgba(255,140,40,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
      t.refresh();
      t.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    if (!this.textures.exists('sinal-fumaca')) {
      const t = this.textures.createCanvas('sinal-fumaca', 64, 96)!;
      const c = t.getContext();
      // Bolhas cada vez maiores e mais claras subindo e se inclinando com o vento.
      for (let i = 0; i < 9; i++) {
        const f = i / 8;
        const cx = 26 + Math.sin(f * 2.4) * 6 + f * 8;
        const cy = 90 - f * 76;
        const r = 5 + f * 13;
        const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
        const a = 1 - f * 0.4;
        g.addColorStop(0, `rgba(200,192,178,${a})`);
        g.addColorStop(1, 'rgba(200,192,178,0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(cx, cy, r, 0, Math.PI * 2);
        c.fill();
      }
      t.refresh();
      t.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
  }

  /** Mostra luzes e fumaça avistadas além do raio de visão; ficam por cima da névoa. */
  private updateSignals(time: number): void {
    this.nightLayer.setFillStyle(0x1c1030, this.session.sky.darkness);
    this.seen = this.session.signals;
    const zoom = this.cameras.main.zoom;
    // Mesma regra dos ícones: luz e fumaça acompanham o tamanho das construções em cada zoom.
    const inv = iconZoomFactor(zoom) / zoom;
    const alive = new Set<string>();
    for (const s of this.seen) {
      const look = SIGNAL_KINDS[s.kind].look;
      alive.add(s.id);
      let img = this.signalImages.get(s.id);
      if (!img) {
        img = this.add.image(0, 0, `sinal-${look}`).setDepth(3.2);
        if (look === 'luz') img.setBlendMode(Phaser.BlendModes.ADD);
        else img.setOrigin(0.5, 1);
        this.signalImages.set(s.id, img);
      }
      // Tamanho e brilho seguem a intensidade (tier do lugar); a distância só esmaece um pouco.
      const size = SIGNAL_PX[look] * (0.4 + 0.6 * s.intensity) * inv;
      const fade = (0.35 + 0.65 * s.intensity) * (0.6 + 0.4 * s.clarity);
      if (look === 'luz') {
        // Tremula de leve, como fogo e lampiões vistos de longe.
        const flicker = 0.85 + 0.15 * Math.sin(time / 260 + s.x * 1.7 + s.y);
        img.setPosition(center(s.x), center(s.y)).setDisplaySize(size, size).setAlpha(fade * flicker);
      } else {
        img.setPosition(center(s.x), center(s.y)).setDisplaySize((size * 2) / 3, size).setAlpha(fade * 0.9);
      }
    }
    for (const [id, img] of this.signalImages) {
      if (alive.has(id)) continue;
      img.destroy();
      this.signalImages.delete(id);
    }
  }

  /** Sinal avistado perto de uma casa, para o texto ao passar o mouse. */
  private signalNear(x: number, y: number): SeenSignal | undefined {
    const zoom = this.cameras.main.zoom;
    const radius = Math.max(1.5, (ICON_SIZE * iconZoomFactor(zoom)) / 3 / (TILE_PX * zoom));
    return this.seen.find((s) => Math.abs(s.x - x) <= radius && Math.abs(s.y - y) <= radius);
  }

  /** Move a camada do raio de visão para a posição contínua da caravana. */
  private updateSight(x: number, y: number): void {
    const [ox, oy] = this.sightPos;
    // Um mínimo só para o chão sob a caravana não sumir no escuro.
    const radius = Math.max(MIN_SIGHT_DRAW, this.session.visionRadius);
    if (Math.abs(ox - x) < 1e-4 && Math.abs(oy - y) < 1e-4 && Math.abs(radius - this.sightRadius) < 1e-3) return;
    this.sightPos = [x, y];
    this.sightRadius = radius;
    const map = this.session.map;
    const cx = center(x);
    const cy = center(y);
    const r = SIGHT_OUTER * radius * TILE_PX;
    this.sightImage.setPosition(cx, cy).setDisplaySize(r * 2, r * 2);
    const W = map.width * TILE_PX;
    const H = map.height * TILE_PX;
    const g = this.sightFrame.clear().fillStyle(0x1a0f0a, OUT_OF_SIGHT / 255);
    // Moldura em volta do quadrado da imagem, cobrindo o resto do mapa.
    g.fillRect(0, 0, W, Math.max(0, cy - r));
    g.fillRect(0, cy + r, W, Math.max(0, H - (cy + r)));
    g.fillRect(0, cy - r, Math.max(0, cx - r), r * 2);
    g.fillRect(cx + r, cy - r, Math.max(0, W - (cx + r)), r * 2);
    this.tintOutOfSight();
  }

  /** Ícones e nomes fora do raio de visão escurecem como o chão em volta deles. */
  private tintOutOfSight(): void {
    const [sx, sy] = this.sightPos;
    for (const m of this.markers) {
      const d = Math.hypot(m.place.x - sx, m.place.y - sy) / this.sightRadius;
      const v = Math.min(1, Math.max(0, (d - 0.8) / 0.5));
      const k = 1 - (OUT_OF_SIGHT / 255) * v * v * (3 - 2 * v);
      const c = Math.round(255 * k);
      const tint = (c << 16) | (c << 8) | c;
      m.icon.setTint(tint);
      m.label.setTint(tint);
    }
  }

  private refreshFog(): void {
    const s = this.session;
    const map = s.map;
    this.fogVersion = s.fogVersion;
    const dirty = s.fog.dirty;
    s.fog.dirty = null;
    if (dirty) {
      const x0 = Math.max(0, dirty.x0 - FOG_SOFT);
      const y0 = Math.max(0, dirty.y0 - FOG_SOFT);
      const x1 = Math.min(map.width - 1, dirty.x1 + FOG_SOFT);
      const y1 = Math.min(map.height - 1, dirty.y1 + FOG_SOFT);
      const data = this.fogImage.data;
      const seen = (x: number, y: number) => s.fog.isExplored(x, y);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const o = (y * map.width + x) * 4;
          const rgb = [26, 15, 10];
          // Quanto da vizinhança ainda é desconhecida: 0 no meio do descoberto, 1 no meio da névoa.
          let hidden = 0;
          let total = 0;
          for (let dy = -FOG_SOFT; dy <= FOG_SOFT; dy++) {
            for (let dx = -FOG_SOFT; dx <= FOG_SOFT; dx++) {
              if (dx * dx + dy * dy > FOG_SOFT * FOG_SOFT) continue;
              total++;
              if (!seen(x + dx, y + dy)) hidden++;
            }
          }
          const t = hidden / total;
          const alpha = Math.round(248 * t * t * (3 - 2 * t));
          data[o] = rgb[0];
          data[o + 1] = rgb[1];
          data[o + 2] = rgb[2];
          data[o + 3] = alpha;
        }
      }
      const ctx = this.fogTexture.getContext();
      ctx.putImageData(this.fogImage, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
      this.fogTexture.refresh();
      // refresh() recria a textura na GPU; o filtro suave precisa ser reaplicado.
      this.fogTexture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }

    for (const m of this.markers) m.known = s.fog.isExplored(m.place.x, m.place.y);
    this.tintOutOfSight();
    this.applyScreenScale();
  }

  /** Pontos suaves de cada caminho, calculados uma vez só. */
  private smoothCacheMap = new WeakMap<object, [number, number][]>();
  private smoothCache(path: Path): [number, number][] {
    let pts = this.smoothCacheMap.get(path);
    if (!pts) {
      pts = smoothPoints(path);
      this.smoothCacheMap.set(path, pts);
    }
    return pts;
  }

  private drawPath(): void {
    const g = this.pathGfx.clear();
    this.drawPlan(g);
    const a = this.session.activity;
    if (a.kind !== 'travel') return;
    const zoom = this.cameras.main.zoom;
    const tiles = a.path.tiles;
    const pts = this.smoothCache(a.path);
    const step = Math.max(1, Math.round(2 / zoom));
    for (const [color, radius] of [
      [0x2a1a14, 2.2],
      [0xf3d9a4, 1.3],
    ]) {
      g.fillStyle(color, 1);
      for (let i = a.seg + 1; i < tiles.length - 1; i += step) {
        const [px, py] = pts[i];
        g.fillCircle(center(px), center(py), radius / zoom);
      }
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

  /**
   * Plano de viagem: o caminho de cada trecho em pontinhos laranja e cada parada com um
   * marco numerado. O tamanho fica igual na tela em qualquer zoom.
   */
  private drawPlan(g: Phaser.GameObjects.Graphics): void {
    const legs = this.session.legs;
    const zoom = this.cameras.main.zoom;
    const inv = 1 / zoom;
    const step = Math.max(1, Math.round(2 / zoom));
    for (const [color, radius] of [
      [0x2a1a14, 2.4],
      [0xf2914a, 1.5],
    ]) {
      g.fillStyle(color, 1);
      for (const leg of legs) {
        const t = leg.path.tiles;
        const pts = this.smoothCache(leg.path);
        for (let i = 1; i < t.length - 1; i += step) {
          // Pontos sobre a reta do trecho, não sobre a escadinha da grade.
          const [px, py] = pts[i];
          g.fillCircle(center(px), center(py), radius * inv);
        }
      }
    }
    legs.forEach((leg, i) => {
      const x = center(leg.to[0]);
      const y = center(leg.to[1]);
      g.fillStyle(0x2a1a14, 1).fillCircle(x, y, 10 * inv);
      g.fillStyle(0xf2914a, 1).fillCircle(x, y, 8 * inv);
      let label = this.stopLabels[i];
      if (!label) {
        label = this.add
          .text(0, 0, '', { fontFamily: "'Jersey 10', Georgia, serif", fontSize: '12px', fontStyle: 'bold', color: '#2a1a14' })
          .setOrigin(0.5)
          .setResolution(2)
          .setDepth(4.5);
        this.stopLabels.push(label);
      }
      label.setText(String(i + 1)).setPosition(x, y).setScale(inv).setVisible(true);
    });
    for (let i = legs.length; i < this.stopLabels.length; i++) this.stopLabels[i].setVisible(false);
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
      this.pointerIn = true;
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
    this.input.on(Phaser.Input.Events.GAME_OVER, () => {
      this.pointerIn = true;
    });
    this.input.on(Phaser.Input.Events.GAME_OUT, () => {
      this.pointerIn = false;
      this.hoverGfx.clear();
      this.hoverTile = null;
      gameEvents.emit('world-hover', null);
    });
    this.input.on(
      Phaser.Input.Events.POINTER_WHEEL,
      (p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
        // O ponto sob o cursor fica parado enquanto o zoom anda (ver stepZoom).
        this.zoomTo(this.zoomIndex + (dy > 0 ? -1 : 1), { x: p.x, y: p.y });
      },
    );
  }

  /** Escolhe um nível de zoom; a câmera chega lá aos poucos, com `anchor` parado na tela. */
  private zoomTo(level: number, anchor: { x: number; y: number }): void {
    const next = Phaser.Math.Clamp(level, 0, ZOOMS.length - 1);
    if (next === this.zoomIndex) return;
    // Afastar além do ponto em que o mapa enche a tela não muda nada.
    if (next < this.zoomIndex && this.zoomTarget <= this.minZoom() + 1e-6) return;
    this.zoomIndex = Math.max(next, this.firstUsefulZoom());
    this.zoomTarget = this.zoomAt(this.zoomIndex);
    this.zoomAnchor = anchor;
    this.emitZoom();
  }

  /** Conta à barra de zoom do HUD onde o zoom está. */
  private emitZoom(): void {
    const lo = Math.log(ZOOMS[0]);
    const span = Math.log(ZOOMS[ZOOMS.length - 1]) - lo;
    const pos = (z: number) => Phaser.Math.Clamp((Math.log(z) - lo) / span, 0, 1);
    gameEvents.emit('world-zoom', {
      t: pos(this.cameras.main.zoom),
      minT: pos(this.minZoom()),
      levels: ZOOMS.map(pos),
      level: this.zoomIndex,
    });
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
    const region = map.region[i];
    const place = explored ? this.placeNear(x, y) : undefined;
    const signal = place ? undefined : this.signalNear(x, y);
    g.lineStyle(1 / this.cameras.main.zoom, 0xf3d9a4, 0.8);
    g.strokeRect(x * TILE_PX, y * TILE_PX, TILE_PX, TILE_PX);
    gameEvents.emit('world-hover', {
      region: REGIONS[region].name,
      explored,
      city: place?.name ?? (signal ? SIGNAL_KINDS[signal.kind].label : null),
      kind: place ? SETTLEMENT_LABELS[s.settlementType(place)] : null,
    });
  }

  /**
   * Localidade conhecida sob o cursor. A área de cada uma é o desenho dela na tela: o ícone
   * (no tamanho do tier e do zoom) ou o ponto, quando está longe demais para o ícone.
   */
  private placeNear(x: number, y: number): Settlement | undefined {
    const here = cityAt(x, y);
    if (here) return here;
    const zoom = this.cameras.main.zoom;
    const tilePx = TILE_PX * zoom;
    let best: Settlement | undefined;
    let bestD = Infinity;
    for (const m of this.markers) {
      let radius: number;
      if (m.icon.visible) radius = (m.size * iconZoomFactor(zoom) * 0.42) / tilePx;
      else if (m.dot.visible) radius = (m.size / 8 + 4) / tilePx;
      else continue;
      const d = Math.hypot(m.place.x + 0.5 - (x + 0.5), m.place.y + 0.5 - (y + 0.5));
      if (d <= Math.max(1.5, radius) && d < bestD) {
        best = m.place;
        bestD = d;
      }
    }
    return best;
  }

  private clickTile(x: number, y: number): void {
    if (this.session.devTeleport) {
      this.session.teleport(x, y);
      return;
    }
    // Clicar numa localidade conhecida vai direto para ela.
    const place = this.placeNear(x, y);
    if (place) {
      x = place.x;
      y = place.y;
    }
    if (this.session.planning) {
      const planned = this.session.addStop(x, y);
      if (!planned.ok && planned.reason !== 'aqui') this.session.say(REFUSALS[planned.reason]);
      return;
    }
    const result = this.session.travelTo(x, y);
    // Já está nela: entra.
    if (!result.ok && result.reason === 'aqui' && place) gameEvents.emit('town-enter');
    // A câmera fica onde o jogador deixou; só volta à caravana pelo botão de centralizar.
    if (!result.ok && result.reason !== 'aqui') this.session.say(REFUSALS[result.reason]);
  }

  /**
   * Leva o zoom da câmera até zoomTarget em cerca de um quarto de segundo, desacelerando
   * no fim. O passo é proporcional (em escala logarítmica), então afastar e aproximar
   * têm o mesmo ritmo.
   */
  private stepZoom(dt: number): void {
    const cam = this.cameras.main;
    if (cam.zoom === this.zoomTarget) return;
    const ease = 1 - Math.exp(-dt * 14);
    let zoom = cam.zoom * Math.pow(this.zoomTarget / cam.zoom, ease);
    if (Math.abs(Math.log(zoom / this.zoomTarget)) < 0.004) zoom = this.zoomTarget;
    const a = this.zoomAnchor;
    const before = a && cam.getWorldPoint(a.x, a.y);
    cam.setZoom(zoom);
    if (a && before && !this.follow) {
      cam.preRender();
      const after = cam.getWorldPoint(a.x, a.y);
      cam.setScroll(cam.scrollX + before.x - after.x, cam.scrollY + before.y - after.y);
    }
    if (zoom === this.zoomTarget) this.zoomAnchor = null;
    this.emitZoom();
    this.hoverTile = null;
    const p = this.input.activePointer;
    if (p) this.updateHover(p);
  }
}
