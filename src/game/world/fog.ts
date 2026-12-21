/** Névoa de guerra: um bit por casa, 1 = já vista. */
export class Fog {
  readonly bits: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
    bits?: Uint8Array,
  ) {
    this.bits = bits ?? new Uint8Array(Math.ceil((width * height) / 8));
  }

  isExplored(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    const i = y * this.width + x;
    return (this.bits[i >> 3] & (1 << (i & 7))) !== 0;
  }

  /** Revela um círculo; devolve quantas casas eram novas. */
  reveal(cx: number, cy: number, radius: number): number {
    let fresh = 0;
    const r2 = radius * radius;
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
        if (x < 0 || y < 0 || x >= this.width || y >= this.height) continue;
        if ((x - cx) ** 2 + (y - cy) ** 2 > r2) continue;
        const i = y * this.width + x;
        const mask = 1 << (i & 7);
        if (!(this.bits[i >> 3] & mask)) {
          this.bits[i >> 3] |= mask;
          fresh++;
        }
      }
    }
    return fresh;
  }

  /** Texto compacto (base64) para guardar no save. */
  encode(): string {
    let s = '';
    for (let i = 0; i < this.bits.length; i += 0x8000) {
      s += String.fromCharCode(...this.bits.subarray(i, i + 0x8000));
    }
    return btoa(s);
  }

  static decode(width: number, height: number, text: string | undefined): Fog {
    const fog = new Fog(width, height);
    if (!text) return fog;
    try {
      const raw = atob(text);
      for (let i = 0; i < Math.min(raw.length, fog.bits.length); i++) fog.bits[i] = raw.charCodeAt(i);
    } catch {
      // Save corrompido: começa com o mapa coberto.
    }
    return fog;
  }
}
