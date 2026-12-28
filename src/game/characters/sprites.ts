import { BODIES, LAYER_ORDER, type Appearance, type BodyCatalog, type BodyType, type LayerSlot } from './appearance';
import { START_EQUIPMENT, wornLayers, type Equipment } from '../items/items';
import { isSkin, recolor, type PixelFilter } from './recolor';

/** As 8 direções, girando no sentido horário a partir do sul. */
export const DIRECTIONS8 = ['south', 'south-west', 'west', 'north-west', 'north', 'north-east', 'east', 'south-east'] as const;
export type Direction8 = (typeof DIRECTIONS8)[number];

export interface AnimationInfo {
  frameWidth: number;
  frameHeight: number;
  frames: number;
  footY?: number;
}

export interface CharacterManifest {
  directions: string[];
  mirrored: Record<string, string>;
  /** Peças ("corpo/opção") ainda sem animação boa do PixelLab: com elas, o personagem fica parado no primeiro quadro. */
  still?: string[];
  bodies: Record<
    BodyType,
    {
      animations: Record<string, AnimationInfo>;
      /** camada -> opção -> animação -> arquivo */
      layers: Partial<Record<LayerSlot, Record<string, Record<string, string>>>>;
      /** arma -> direção -> ponta dela na mira, em pontos a partir do pé do boneco. */
      muzzles?: Record<string, Record<string, [number, number]>>;
      /** O mesmo, com a arma branca erguida, antes do golpe. */
      windups?: Record<string, Record<string, [number, number]>>;
    }
  >;
}

/** Cor escolhida para cada camada; as que não estão aqui ficam com a cor da arte. */
const COLOR_OF: Partial<Record<LayerSlot, (a: Appearance) => string>> = {
  corpo: (a) => a.skin,
  calca: (a) => a.pantsColor,
  camisa: (a) => a.shirtColor,
  barba: (a) => a.hairColor,
  cabelo: (a) => a.hairColor,
};

const FILTER_OF: Partial<Record<LayerSlot, PixelFilter>> = { corpo: isSkin };

/** Qual opção de cada camada a aparência e a roupa usam (null = camada vazia). */
export function layerOptions(a: Appearance, equipment: Equipment = START_EQUIPMENT): Record<LayerSlot, string | null> {
  const worn = wornLayers(equipment);
  return {
    corpo: 'base',
    calca: worn.calca ?? null,
    camisa: worn.camisa ?? null,
    maos: worn.maos ?? null,
    barba: a.beard,
    cabelo: a.hair,
  };
}

let shared: Promise<CharacterSprites> | null = null;

/** Folhas dos personagens carregadas uma vez só, para o acampamento e as telas. */
export function sharedCharacterSprites(): Promise<CharacterSprites> {
  shared ??= CharacterSprites.load(`${import.meta.env.BASE_URL}sprites/personagens/`).catch((e: unknown) => {
    shared = null; // tenta de novo no próximo pedido
    throw e;
  });
  return shared;
}

/**
 * Folhas de sprite dos personagens em camadas, com troca de cor por código.
 * Cada combinação (camada + cor) é pintada uma vez e guardada.
 */
export class CharacterSprites {
  private images = new Map<string, HTMLImageElement>();
  private painted = new Map<string, HTMLCanvasElement>();
  /** Folhas de arma pedidas e ainda a caminho. */
  private waiting = new Set<string>();
  /** Sobe a cada folha de arma que chega, para quem guarda o desenho saber que precisa refazer. */
  revision = 0;

  private constructor(
    readonly manifest: CharacterManifest,
    private readonly base: string,
  ) {}

  static async load(base = '/sprites/personagens/'): Promise<CharacterSprites> {
    const res = await fetch(base + 'manifest.json');
    if (!res.ok) throw new Error('manifest de personagens não encontrado');
    const sprites = new CharacterSprites((await res.json()) as CharacterManifest, base);
    const files = new Set<string>();
    for (const body of BODIES)
      for (const [slot, options] of Object.entries(sprites.manifest.bodies[body].layers))
        // São muitas armas e cada um usa uma: a folha só vem quando a arma aparece.
        if (slot !== 'maos')
        for (const anims of Object.values(options ?? {})) for (const f of Object.values(anims)) files.add(f);
    await Promise.all([...files].map((f) => sprites.loadImage(f)));
    return sprites;
  }

  private loadImage(file: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.images.set(file, img);
        resolve();
      };
      img.onerror = () => reject(new Error('falha ao carregar ' + file));
      img.src = this.base + file;
    });
  }

  private fetchLater(file: string): void {
    if (this.waiting.has(file)) return;
    this.waiting.add(file);
    this.loadImage(file).then(
      () => this.revision++,
      () => {}, // sem a folha, o boneco aparece sem a arma
    );
  }

  catalog(body: BodyType): BodyCatalog {
    const layers = this.manifest.bodies[body]?.layers ?? {};
    return { hair: Object.keys(layers.cabelo ?? {}), beard: Object.keys(layers.barba ?? {}) };
  }

  animation(body: BodyType, anim: string): AnimationInfo {
    return this.manifest.bodies[body].animations[anim];
  }

  private layerCanvas(body: BodyType, slot: LayerSlot, option: string, anim: string, color: string | undefined) {
    const file = this.manifest.bodies[body].layers[slot]?.[option]?.[anim];
    if (!file) return null;
    const key = `${file}|${color}`;
    let canvas = this.painted.get(key);
    if (!canvas) {
      const img = this.images.get(file);
      if (!img) {
        this.fetchLater(file);
        return null;
      }
      canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      if (color) {
        const data = ctx.getImageData(0, 0, img.width, img.height);
        recolor(data.data, color, FILTER_OF[slot]);
        ctx.putImageData(data, 0, 0);
      }
      this.painted.set(key, canvas);
    }
    return canvas;
  }

  /** Se a roupa tem alguma peça que ainda não tem animação do PixelLab: o personagem fica parado com ela. */
  isStill(a: Appearance, equipment: Equipment): boolean {
    const options = layerOptions(a, equipment);
    return LAYER_ORDER.some((slot) => this.manifest.still?.includes(`${a.body}/${options[slot]}`));
  }

  /** Armas do corpo que já têm desenho nas mãos: opção -> animações. */
  hands(body: BodyType): Record<string, Record<string, string>> {
    return this.manifest.bodies[body].layers.maos ?? {};
  }

  /**
   * A animação que combina com o que está nas mãos: a de arma longa, se a arma foi feita para ela. Quando
   * falta o parado da arma, vale o primeiro quadro do andar (`frozen`).
   */
  stance(body: BodyType, anim: 'parado' | 'andando', hands: string | null): { anim: string; frozen: boolean } {
    const has = hands ? this.hands(body)[hands] : undefined;
    if (!has) return { anim, frozen: false };
    for (const name of [`${anim}-arma-longa`, anim]) if (has[name]) return { anim: name, frozen: false };
    return has['andando-arma-longa'] ? { anim: 'andando-arma-longa', frozen: true } : { anim, frozen: false };
  }

  /** Animação de atacar com esta arma, se já existe neste corpo: levantar e mirar, ou golpear. */
  aim(body: BodyType, hands: string | null): string | null {
    const has = hands ? this.hands(body)[hands] : undefined;
    return ['mirando-arma-longa', 'atirando-pistola', 'golpe-uma-mao'].find((name) => has?.[name]) ?? null;
  }

  /** De onde sai o tiro (ou onde está a ponta da arma branca; com `raised`, ainda erguida), em pontos a partir do pé do boneco. */
  muzzle(body: BodyType, hands: string, dir: Direction8, raised = false): { x: number; y: number } {
    const source = this.manifest.mirrored[dir] ?? dir;
    const [x, y] = this.manifest.bodies[body][raised ? 'windups' : 'muzzles']?.[hands]?.[source] ?? [0, -40];
    return { x: source === dir ? x : -x, y };
  }

  /** A animação de quem veste `equipment`: com arma longa nas mãos, a de arma longa. */
  pose(body: BodyType, anim: 'parado' | 'andando', equipment: Equipment = START_EQUIPMENT): string {
    return this.stance(body, anim, wornLayers(equipment).maos ?? null).anim;
  }

  /** Desenha o personagem com os pés em (x, y), vestindo `equipment` (a roupa inicial, se não vier) e, se vier, com `hands` nas mãos. */
  draw(
    ctx: CanvasRenderingContext2D,
    a: Appearance,
    anim: string,
    dir: Direction8,
    frame: number,
    x: number,
    y: number,
    scale: number,
    equipment: Equipment = START_EQUIPMENT,
    hands?: string | null,
  ): void {
    const info = this.animation(a.body, anim);
    const source = this.manifest.mirrored[dir] ?? dir;
    const row = this.manifest.directions.indexOf(source);
    const mirrored = source !== dir;
    const { frameWidth: w, frameHeight: h } = info;
    const footY = info.footY ?? h;
    const options = layerOptions(a, equipment);
    if (hands !== undefined) options.maos = hands;
    // As animações vêm sempre do PixelLab; peça que ainda não tem a sua deixa o personagem parado.
    const f = this.isStill(a, equipment) ? 0 : frame % info.frames;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));
    if (mirrored) ctx.scale(-1, 1);
    for (const slot of LAYER_ORDER) {
      const option = options[slot];
      if (!option) continue;
      // A cor da roupa é a do conjunto inicial; armadura e arma usam a cor da própria arte.
      const plain = (slot === 'camisa' || slot === 'calca') && option !== 'inicial';
      const canvas = this.layerCanvas(a.body, slot, option, anim, plain ? undefined : COLOR_OF[slot]?.(a));
      if (!canvas) continue;
      ctx.drawImage(canvas, f * w, row * h, w, h, (-w / 2) * scale, -footY * scale, w * scale, h * scale);
    }
    ctx.restore();
  }
}
