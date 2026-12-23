import Phaser from 'phaser';
import { CAMP_FIRE, CAMP_PLAYER, campLayout, campToScreen, type CampCamel, type CampStationId } from '../camp/layout';
import { gameEvents } from '../events';
import type { WorldSession } from '../world/session';
import { pixelShadowTexture } from './drawing';
import { DEPTH, IsoScene, type Drawn } from './IsoScene';

const GLOW_KEY = 'camp-brilho';
const FLAME_FRAMES = 6;
const CAMEL_KEY = 'camelo-andando-leste-0';

/** Acampamento da caravana em visão isométrica: cada objeto abre uma parte da gestão. */
export class CampScene extends IsoScene {
  private glow!: Phaser.GameObjects.Image;

  constructor() {
    super('Camp');
  }

  protected build(session: WorldSession) {
    // Só em desenvolvimento: permite inspecionar a cena pelo console (window.__acampamento).
    if (import.meta.env.DEV) (globalThis as { __acampamento?: CampScene }).__acampamento = this;
    // Só o camelo tem arte; os outros transportes ficam só no painel até terem a sua.
    const plan = campLayout(session.crew, session.camels);
    for (const o of [CAMP_FIRE, ...plan.decor]) this.place(o.art, o.tx, o.ty);
    this.lightFire();
    for (const station of plan.stations) {
      const parts: Drawn[] = station.objects.map((o) => this.place(o.art, o.tx, o.ty));
      // O nome fica embaixo do objeto principal: a primeira barraca, o primeiro curral.
      const main = parts.slice(0, station.id === 'transportes' ? 3 : 1);
      if (station.id === 'transportes') parts.push(...plan.camels.map((c) => this.placeCamel(c)));
      this.addStation(station, parts, main);
    }
    void this.placePlayer(CAMP_PLAYER, 'membros');
    return plan;
  }

  protected open(id: string): void {
    gameEvents.emit('camp-open', id as CampStationId);
  }

  protected trim(part: Drawn): { x: number; y: number } {
    // O quadro do camelo tem muita margem vazia em volta do desenho.
    return part.texture.key === CAMEL_KEY ? { x: 22, y: 28 } : { x: 0, y: 0 };
  }

  update(time: number, delta: number): void {
    super.update(time, delta);
    if (!this.session) return;
    // De dia o brilho da fogueira quase não aparece; à noite ele tremula em volta dela.
    this.glow.setAlpha((0.12 + this.session.sky.darkness * 0.75) * (0.9 + 0.1 * Math.sin(time / 130) * Math.sin(time / 47)));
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
}
