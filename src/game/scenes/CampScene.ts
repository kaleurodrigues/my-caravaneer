import Phaser from 'phaser';
import { CAMP_FIRE, CAMP_PLAYER, campLayout, campToScreen, type CampStationId, type CampTransport } from '../camp/layout';
import { gameEvents } from '../events';
import { TRANSPORT_SHEETS, transportFps, transportFrame, transportKey } from '../items/transportSprites';
import type { WorldSession } from '../world/session';
import { pixelShadowTexture } from './drawing';
import { DEPTH, IsoScene, type Drawn } from './IsoScene';

const GLOW_KEY = 'camp-brilho';
const FLAME_FRAMES = 6;

/** Acampamento da caravana em visão isométrica: cada objeto abre uma parte da gestão. */
export class CampScene extends IsoScene {
  private glow!: Phaser.GameObjects.Image;
  private herd: { transport: CampTransport; image: Phaser.GameObjects.Image }[] = [];

  constructor() {
    super('Camp');
  }

  protected build(session: WorldSession) {
    // Só em desenvolvimento: permite inspecionar a cena pelo console (window.__acampamento).
    if (import.meta.env.DEV) (globalThis as { __acampamento?: CampScene }).__acampamento = this;
    const plan = campLayout(session.crew, session.transports);
    this.herd = [];
    for (const o of [CAMP_FIRE, ...plan.decor]) this.place(o.art, o.tx, o.ty);
    this.lightFire();
    for (const station of plan.stations) {
      const parts: Drawn[] = station.objects.map((o) => this.place(o.art, o.tx, o.ty));
      // O nome fica embaixo do objeto principal: a primeira barraca, o primeiro curral.
      const main = parts.slice(0, station.id === 'transportes' ? 3 : 1);
      if (station.id === 'transportes') parts.push(...plan.transports.map((t) => this.placeTransport(t)));
      this.addStation(station, parts, main);
    }
    void this.placePlayer(CAMP_PLAYER, 'membros');
    return plan;
  }

  protected open(id: string): void {
    gameEvents.emit('camp-open', id as CampStationId);
  }

  update(time: number, delta: number): void {
    super.update(time, delta);
    if (!this.session) return;
    // Cada animal respira no seu tempo; quem ainda não tem a animação fica parado.
    this.herd.forEach(({ transport: { id, heading }, image }, i) => {
      const { frame, flip } = transportFrame(id, heading, 'parado', Math.floor((time / 1000) * transportFps.parado) + i * 3);
      image.setFrame(frame).setFlipX(flip);
    });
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

  private placeTransport(transport: CampTransport): Phaser.GameObjects.Image {
    const { id, heading } = transport;
    const at = campToScreen(transport.tx, transport.ty);
    const x = Math.round(at.x);
    const y = Math.round(at.y);
    const { foot, height, length } = TRANSPORT_SHEETS[id];
    this.add.image(x, y - 2, pixelShadowTexture(this, Math.round(length * 0.9), Math.round(length * 0.3))).setDepth(DEPTH.shadow);
    const image = this.add
      .image(x, y, transportKey(id), transportFrame(id, heading).frame)
      .setOrigin(0.5, foot / height)
      .setDepth(y);
    this.herd.push({ transport, image });
    return image;
  }
}
