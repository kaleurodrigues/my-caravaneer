import { LAYER_ORDER, type Appearance, type BodyCatalog, type BodyType, type LayerSlot } from './appearance';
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
  bodies: Record<
    BodyType,
    {
      animations: Record<string, AnimationInfo>;
      /** camada -> opção -> animação -> arquivo */
      layers: Partial<Record<LayerSlot, Record<string, Record<string, string>>>>;
    }
  >;
}

const COLOR_OF: Record<LayerSlot, (a: Appearance) => string> = {
  corpo: (a) => a.skin,
  calca: (a) => a.pantsColor,
  camisa: (a) => a.shirtColor,
  barba: (a) => a.hairColor,
  cabelo: (a) => a.hairColor,
};

const FILTER_OF: Partial<Record<LayerSlot, PixelFilter>> = { corpo: isSkin };

/** Qual opção de cada camada a aparência usa (null = camada vazia). */
export function layerOptions(a: Appearance): Record<LayerSlot, string | null> {
  return { corpo: 'base', calca: 'inicial', camisa: 'inicial', barba: a.beard, cabelo: a.hair };
}

/**
 * Folhas de sprite dos personagens em camadas, com troca de cor por código.
 * Cada combinação (camada + cor) é pintada uma vez e guardada.
 */
export class CharacterSprites {
  private images = new Map<string, HTMLImageElement>();
  private painted = new Map<string, HTMLCanvasElement>();

  private constructor(
    readonly manifest: CharacterManifest,
    private readonly base: string,
  ) {}

  static async load(base = '/sprites/personagens/'): Promise<CharacterSprites> {
    const res = await fetch(base + 'manifest.json');
    if (!res.ok) throw new Error('manifest de personagens não encontrado');
    const sprites = new CharacterSprites((await res.json()) as CharacterManifest, base);
    const files = new Set<string>();
    for (const body of Object.values(sprites.manifest.bodies))
      for (const options of Object.values(body.layers))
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

  catalog(body: BodyType): BodyCatalog {
    const layers = this.manifest.bodies[body]?.layers ?? {};
    return { hair: Object.keys(layers.cabelo ?? {}), beard: Object.keys(layers.barba ?? {}) };
  }

  animation(body: BodyType, anim: string): AnimationInfo {
    return this.manifest.bodies[body].animations[anim];
  }

  private layerCanvas(body: BodyType, slot: LayerSlot, option: string, anim: string, color: string) {
    const file = this.manifest.bodies[body].layers[slot]?.[option]?.[anim];
    if (!file) return null;
    const key = `${file}|${color}`;
    let canvas = this.painted.get(key);
    if (!canvas) {
      const img = this.images.get(file)!;
      canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, img.width, img.height);
      recolor(data.data, color, FILTER_OF[slot]);
      ctx.putImageData(data, 0, 0);
      this.painted.set(key, canvas);
    }
    return canvas;
  }

  /** Desenha o personagem com os pés em (x, y). */
  draw(
    ctx: CanvasRenderingContext2D,
    a: Appearance,
    anim: string,
    dir: Direction8,
    frame: number,
    x: number,
    y: number,
    scale: number,
  ): void {
    const info = this.animation(a.body, anim);
    const source = this.manifest.mirrored[dir] ?? dir;
    const row = this.manifest.directions.indexOf(source);
    const mirrored = source !== dir;
    const f = frame % info.frames;
    const { frameWidth: w, frameHeight: h } = info;
    const footY = info.footY ?? h;
    const options = layerOptions(a);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));
    if (mirrored) ctx.scale(-1, 1);
    for (const slot of LAYER_ORDER) {
      const option = options[slot];
      if (!option) continue;
      const canvas = this.layerCanvas(a.body, slot, option, anim, COLOR_OF[slot](a));
      if (!canvas) continue;
      ctx.drawImage(canvas, f * w, row * h, w, h, (-w / 2) * scale, -footY * scale, w * scale, h * scale);
    }
    ctx.restore();
  }
}
