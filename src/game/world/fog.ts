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
    if (fresh) this.markDirty(Math.floor(cx - radius), Math.floor(cy - radius), Math.ceil(cx + radius), Math.ceil(cy + radius));
    return fresh;
  }

  /** Retângulo (em casas) que mudou desde a última vez que a tela redesenhou a névoa. */
  dirty: { x0: number; y0: number; x1: number; y1: number } | null = null;

  markDirty(x0: number, y0: number, x1: number, y1: number): void {
    const d = this.dirty;
    this.dirty = d
      ? { x0: Math.min(d.x0, x0), y0: Math.min(d.y0, y0), x1: Math.max(d.x1, x1), y1: Math.max(d.y1, y1) }
      : { x0, y0, x1, y1 };
  }

  markAllDirty(): void {
    this.dirty = { x0: 0, y0: 0, x1: this.width - 1, y1: this.height - 1 };
  }

  /**
   * Texto compacto para guardar no save: comprimentos de sequências alternadas de
   * casas cobertas e vistas (começando pelas cobertas), em base 36 separados por vírgula.
   * A névoa vista forma manchas contínuas, então isso fica pequeno mesmo num mapa enorme.
   */
  encode(): string {
    const runs: string[] = [];
    const total = this.width * this.height;
    let current = false;
    let run = 0;
    for (let i = 0; i < total; i++) {
      const bit = (this.bits[i >> 3] & (1 << (i & 7))) !== 0;
      if (bit === current) run++;
      else {
        runs.push(run.toString(36));
        current = bit;
        run = 1;
      }
    }
    runs.push(run.toString(36));
    return runs.join(',');
  }

  static decode(width: number, height: number, text: string | undefined): Fog {
    const fog = new Fog(width, height);
    if (!text) return fog;
    const total = width * height;
    let i = 0;
    let bit = false;
    for (const part of text.split(',')) {
      const run = parseInt(part, 36);
      if (!Number.isFinite(run) || run < 0) return new Fog(width, height); // corrompido: coberto
      if (bit) {
        for (let k = i; k < Math.min(i + run, total); k++) fog.bits[k >> 3] |= 1 << (k & 7);
      }
      i += run;
      bit = !bit;
    }
    return fog;
  }
}
