import Phaser from 'phaser';
import { BURST_GAP, BattleField, HALF, OBSTACLES, SHOOTING, blowFrame, getActiveBattle, shotFrame, shotKick, timesOf, type Tile, type Unit } from '../battle/field';
import { campToScreen, screenToCamp } from '../camp/layout';
import { sharedCharacterSprites, type CharacterSprites } from '../characters/sprites';
import { pixelShadowTexture } from './drawing';
import { DEPTH, IsoScene } from './IsoScene';

const key = (i: number) => `batalha-${i}`;
/** Quadros por segundo: o andar combina com a velocidade do passo; parado é a respiração do acampamento. */
const FPS = { andando: 10, parado: 6 };
/** Lado do desenho de cada boneco e onde ficam os pés nele: cabe o maior quadro, o do golpe. */
const CANVAS = 128;
const FOOT = 104;
/** Velocidade do virote, em pontos da arte por segundo, e quanto dura o risco da bala. */
const BOLT_SPEED = 620;
const TRACER = 0.07;
/** O mesmo para o jato de fogo e para o que explode. */
const FLAME_SPEED = 340;
const SHELL_SPEED = 460;
/** Altura do peito do alvo, onde o tiro chega. */
const CHEST = 34;
/** Folga de areia em volta do campo, em pixels da arte. */
const MARGIN = 160;

interface Point {
  x: number;
  y: number;
}
type Dot = (x: number, y: number, size: number, color: number, alpha?: number) => void;

interface UnitView {
  body: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  drawn: string;
}

/** Seta deitada no quadrado, apontando para o lado (1, 0) da casa: pontos em frações dela. */
const ARROW = [[-0.26, -0.09], [0.02, -0.09], [0.02, -0.22], [0.28, 0], [0.02, 0.22], [0.02, 0.09], [-0.26, 0.09]];

/** Campo de batalha de teste, aberto pelo menu Dev: clicar num boneco escolhe e clicar no chão manda andar. */
export class BattleScene extends IsoScene {
  protected daylight = true;
  private field!: BattleField;
  private sprites: CharacterSprites | null = null;
  private units: UnitView[] = [];
  private pointerIn = true;
  private lines!: Phaser.GameObjects.Graphics;
  private marks!: Phaser.GameObjects.Graphics;
  /** Clarão, fumaça e projéteis, por cima dos bonecos. */
  private effects!: Phaser.GameObjects.Graphics;
  /** Custo do caminho, ao lado do cursor. */
  private price!: Phaser.GameObjects.Text;

  constructor() {
    super('Battle');
  }

  protected build() {
    this.field = getActiveBattle() ?? new BattleField();
    this.sprites = null;
    this.units = [];
    for (const o of OBSTACLES) this.place(o.art, o.tx, o.ty);
    this.lines = this.add.graphics().setDepth(DEPTH.ground + 1);
    this.marks = this.add.graphics().setDepth(DEPTH.ground + 2);
    this.effects = this.add.graphics().setDepth(DEPTH.fire);
    this.price = this.add
      .text(0, 0, '', { fontFamily: "'Jersey 10', monospace", fontSize: '18px', color: '#1c1410', backgroundColor: '#f4ecdc', padding: { x: 7, y: 3 } })
      .setResolution(2)
      .setDepth(DEPTH.label)
      .setVisible(false);
    this.lines.lineStyle(1, 0x5e2a1c, 0.35);
    for (let tx = -HALF; tx <= HALF; tx++) for (let ty = -HALF; ty <= HALF; ty++) this.lines.strokePoints(this.diamond({ tx, ty }), true);
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => !this.dragged && this.click(p));
    this.pointerIn = true;
    // Com o mouse sobre o painel, o caminho e o custo somem.
    this.input.on('gameout', () => (this.pointerIn = false));
    this.input.on('gameover', () => (this.pointerIn = true));
    void this.loadUnits();
    const side = (2 * HALF + 1) * 32;
    return {
      bounds: { x: -side - MARGIN, y: -side / 2 - MARGIN, width: 2 * (side + MARGIN), height: side + 2 * MARGIN },
      trodden: { areas: [{ x: 0, y: 0, rx: side * 0.7, ry: side * 0.35 }], paths: [] },
    };
  }

  protected open(): void {}

  update(time: number, delta: number): void {
    super.update(time, delta);
    if (!this.session) return;
    this.field.tick(Math.min(delta, 100) / 1000);
    this.lines.setVisible(this.field.grid);
    this.drawMarks();
    this.field.units.forEach((_, i) => this.drawUnit(i));
    this.effects.clear();
    for (const u of this.field.units) if (u.shot) this.drawShot(u);
  }

  private diamond({ tx, ty }: Tile, inset = 0): Phaser.Math.Vector2[] {
    const { x, y } = campToScreen(tx, ty);
    const v = (dx: number, dy: number) => new Phaser.Math.Vector2(x + dx, y + dy);
    return [v(0, -16 + inset / 2), v(32 - inset, 0), v(0, 16 - inset / 2), v(-32 + inset, 0)];
  }

  /** Pinta um caminho: cada quadrado claro, com a seta do passo que leva a ele. */
  private drawPath(g: Phaser.GameObjects.Graphics, from: Tile, path: Tile[], color: number): void {
    let last = from;
    for (const t of path) {
      g.fillStyle(color, 0.5).fillPoints(this.diamond(t, 2), true);
      const [dx, dy] = [t.tx - last.tx, t.ty - last.ty];
      const size = Math.hypot(dx, dy);
      const [cos, sin] = [dx / size, dy / size];
      const points = ARROW.map(([a, b]) => {
        const p = campToScreen(t.tx + a * cos - b * sin, t.ty + a * sin + b * cos);
        return new Phaser.Math.Vector2(p.x, p.y);
      });
      g.fillStyle(0x8a6a4a, 0.85).fillPoints(points, true);
      last = t;
    }
  }

  private async loadUnits(): Promise<void> {
    const sprites = await sharedCharacterSprites().catch(() => null);
    if (!sprites || !this.sys.isActive()) return;
    this.sprites = sprites;
    this.units = this.field.units.map((_, i) => {
      if (this.textures.exists(key(i))) this.textures.remove(key(i));
      this.textures.createCanvas(key(i), CANVAS, CANVAS);
      return { body: this.add.image(0, 0, key(i)), shadow: this.add.image(0, 0, pixelShadowTexture(this, 26, 10)).setDepth(DEPTH.shadow), drawn: '' };
    });
  }

  private drawUnit(i: number): void {
    const view = this.units[i];
    if (!view || !this.sprites) return;
    const u = this.field.units[i];
    const { x, y } = campToScreen(u.x, u.y);
    const push = this.recoil(u);
    view.body.setPosition(x + push.x, y + push.y).setDepth(y);
    view.shadow.setPosition(x + 1, y);
    const move = u.path.length ? 'andando' : 'parado';
    const aim = u.shot && this.sprites.aim(u.look.body, u.hands);
    const { anim, frozen } = aim ? { anim: aim, frozen: false } : this.sprites.stance(u.look.body, move, u.hands);
    const info = this.sprites.animation(u.look.body, anim);
    const frame = aim ? (aim === 'golpe-uma-mao' ? blowFrame(u.shot!.time) : shotFrame(u.shot!.time, info.frames)) : frozen ? 0 : Math.floor(u.time * FPS[move]) % info.frames;
    const drawn = `${anim}-${u.dir}-${frame}-${u.hands}-${this.sprites.revision}`;
    if (drawn === view.drawn) return;
    view.drawn = drawn;
    const tex = this.textures.get(key(i)) as Phaser.Textures.CanvasTexture;
    tex.context.clearRect(0, 0, CANVAS, CANVAS);
    this.sprites.draw(tex.context, u.look, anim, u.dir, frame, CANVAS / 2, FOOT, 1, undefined, u.hands);
    tex.refresh();
    view.body.setOrigin(0.5, FOOT / CANVAS);
  }

  /** Direção do tiro na tela, com tamanho 1. */
  private aimLine(u: Unit): { x: number; y: number } {
    const from = campToScreen(u.x, u.y);
    const to = campToScreen(u.shot!.target.tx, u.shot!.target.ty);
    const far = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    return { x: (to.x - from.x) / far, y: (to.y - from.y) / far };
  }

  /** Quanto o coice empurra o boneco para trás, em pontos inteiros da arte. */
  private recoil(u: Unit): { x: number; y: number } {
    const kick = u.shot && u.hands ? shotKick(u.shot.time, timesOf(SHOOTING[u.hands])) * SHOOTING[u.hands].kick : 0;
    if (!kick) return { x: 0, y: 0 };
    const line = this.aimLine(u);
    return { x: -Math.round(line.x * kick), y: -Math.round(line.y * kick) };
  }

  /** O disparo por cima da cena: clarão, fumaça e risco da bala, ou o virote voando; e a poeira onde ele chega. */
  private drawShot(u: Unit): void {
    if (!this.sprites || !u.hands || !u.shot) return;
    const { effect, burst = 1, thrown } = SHOOTING[u.hands];
    const t = u.shot.time - timesOf(SHOOTING[u.hands]).fire;
    if (t < 0) return;
    const g = this.effects;
    const dot = (x: number, y: number, size: number, color: number, alpha = 1) => g.fillStyle(color, alpha).fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
    const at = campToScreen(u.x, u.y);
    const tip = this.sprites.muzzle(u.look.body, u.hands, u.dir, thrown);
    const from = { x: at.x + tip.x, y: at.y + tip.y };
    const to = campToScreen(u.shot.target.tx, u.shot.target.ty);
    to.y -= this.field.units.some((o) => o !== u && BattleField.tileOf(o).tx === u.shot!.target.tx && BattleField.tileOf(o).ty === u.shot!.target.ty) ? CHEST : 2;
    const far = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const line = { x: (to.x - from.x) / far, y: (to.y - from.y) / far };
    // O clarão e a fumaça saem para onde a arma aponta, mesmo com o alvo colado no boneco.
    const aim = this.aimLine(u);
    const side = { x: -aim.y, y: aim.x };
    // Alvo tão perto que ficaria para trás da ponta da arma: o projétil não aparece.
    const flies = line.x * aim.x + line.y * aim.y > 0.5;
    const powder = effect === 'polvora';
    const arrive = powder ? TRACER / 2 : effect === 'golpe' ? 0.03 : effect === 'fogo' ? far / FLAME_SPEED : effect === 'explosivo' ? far / SHELL_SPEED : far / BOLT_SPEED;
    if (effect === 'explosivo') return this.drawBlast(dot, from, to, t, arrive, far, !!thrown);
    if (effect === 'fogo') return this.drawFlames(dot, from, line, side, t, far);
    if (powder) {
      // Rajada: o clarão e o risco se repetem; a fumaça é uma só.
      const shot = Math.min(burst - 1, Math.floor(t / BURST_GAP));
      const s0 = t - shot * BURST_GAP;
      if (s0 < TRACER && flies) for (let i = 8; i < far; i += 2) dot(from.x + line.x * i, from.y + line.y * i, 1, 0xfff0c0, 0.8);
      // Clarão em estrela, que encolhe em três passos.
      const flash = s0 < 0.04 ? 3 : s0 < 0.08 ? 2 : s0 < 0.11 ? 1 : 0;
      if (flash) {
        for (let i = 0; i < flash * 5; i++) dot(from.x + aim.x * i, from.y + aim.y * i, Math.max(1, flash * 2 - Math.floor(i / 3)), i < flash * 2 ? 0xfffbe0 : 0xffb340);
        for (const s of [-1, 1]) for (let i = 1; i <= flash * 2; i++) dot(from.x + (side.x * s + aim.x * 0.5) * i, from.y + (side.y * s + aim.y * 0.5) * i, 2, 0xffd36a);
      }
      // Fumaça: bolas que se abrem, sobem e somem.
      for (let i = 0; i < 6; i++) {
        const age = t - 0.03 - i * 0.02;
        if (age < 0 || age > 0.6) continue;
        const drift = 5 + age * (26 - i * 3);
        dot(from.x + aim.x * drift + side.x * ((i % 3) - 1) * (2 + age * 7), from.y + aim.y * drift + side.y * ((i % 3) - 1) * (2 + age * 7) - age * 14, 2 + Math.floor(age * 9), 0xd8cdb8, 0.6 * (1 - age / 0.6));
      }
    } else if (effect === 'golpe') {
      // Rastro: um arco da ponta erguida até a do acerto, que some a partir do começo.
      const up = this.sprites.muzzle(u.look.body, u.hands, u.dir, true);
      const start = { x: at.x + up.x, y: at.y + up.y };
      const bulge = { x: (start.x + from.x) / 2 - at.x, y: (start.y + from.y) / 2 - (at.y - 36) };
      const size = Math.hypot(bulge.x, bulge.y) || 1;
      const mid = { x: (start.x + from.x) / 2 + (bulge.x / size) * 22, y: (start.y + from.y) / 2 + (bulge.y / size) * 22 };
      const fade = t / 0.18;
      for (let i = 0; fade < 1 && i <= 44; i++) {
        const k = i / 44;
        if (k < fade) continue;
        const [a, b, c] = [(1 - k) ** 2, 2 * (1 - k) * k, k ** 2];
        dot(a * start.x + b * mid.x + c * from.x, a * start.y + b * mid.y + c * from.y, k > 0.75 ? 3 : k > 0.4 ? 2 : 1, 0xfff4dc, 0.75 * k * (1 - fade * 0.6));
      }
    } else if (t < arrive && flies) {
      const d = t * BOLT_SPEED;
      for (let i = 0; i < 9 && d - i > 0; i++) dot(from.x + line.x * (d - i), from.y + line.y * (d - i), i === 0 ? 2 : 1, i < 2 ? 0xc9ced2 : i > 6 ? 0xb8643a : 0x6b4a32);
    }
    // Poeira (ou estilhaço) onde o tiro chega.
    const hit = t - arrive;
    if (hit < 0 || hit > 0.35) return;
    for (let i = 0; i < 7; i++) {
      const angle = Math.PI + (Math.PI * (i + 0.5)) / 7;
      const r = 2 + hit * 34 * (0.7 + (i % 3) * 0.2);
      dot(to.x + Math.cos(angle) * r, to.y + Math.sin(angle) * r * 0.8 + hit * hit * 60, i % 2 ? 2 : 3, i % 2 ? 0xb8864e : 0xf2d29b, 1 - hit / 0.35);
    }
  }

  /** Granada, foguete ou garrafa: o projétil voa (em arco, se jogado com a mão) e explode no alvo. */
  private drawBlast(dot: Dot, from: Point, to: Point, t: number, arrive: number, far: number, thrown: boolean): void {
    if (t < arrive) {
      const k = t / arrive;
      const lift = Math.sin(k * Math.PI) * (thrown ? 26 + far * 0.12 : 6);
      const at = (q: number) => ({ x: from.x + (to.x - from.x) * q, y: from.y + (to.y - from.y) * q });
      const p = at(k);
      dot(p.x, p.y - lift, 4, 0x2f3b26);
      dot(p.x - 1, p.y - lift - 1, 2, 0x8d9a6a);
      // Rastro de fumaça do foguete.
      if (!thrown) for (let i = 1; i < 9; i++) if (k - i * 0.03 > 0) dot(at(k - i * 0.03).x, at(k - i * 0.03).y - lift + (i % 2), 2 + (i >> 2), 0xd8cdb8, 0.6 - i * 0.06);
      return;
    }
    const age = t - arrive;
    if (age > 0.75) return;
    // Bolas de fogo que abrem e viram fumaça: as de fora escurecem primeiro, e o miolo fica claro por último.
    const ball = (x: number, y: number, r: number, color: number, alpha: number) => {
      for (let h = -r; h <= r; h += 2) {
        const w = Math.round(Math.sqrt(Math.max(0, r * r - h * h)));
        if (w > 0) this.effects.fillStyle(color, alpha).fillRect(Math.round(x) - w, Math.round(y + h), w * 2, 2);
      }
    };
    const grow = 1 - (1 - Math.min(1, age * 3.5)) ** 2;
    for (let i = 33; i >= 0; i--) {
      const out = Math.sqrt(i / 34);
      const angle = i * 2.4;
      const old = age / 0.75 + out * 0.35;
      const color = old < 0.22 ? 0xfffbe0 : old < 0.45 ? 0xffc14a : old < 0.7 ? 0xe8702a : old < 0.9 ? 0x8a4a2a : 0x5a4d42;
      const r = (9 - out * 3) * (0.5 + grow * 0.6);
      ball(to.x + Math.cos(angle) * out * 26 * grow, to.y - 9 - age * 26 + Math.sin(angle) * out * 17 * grow, r, color, old > 0.9 ? Math.max(0, 0.8 - (age - 0.4) * 2.2) : 1);
    }
    for (let i = 0; i < 10; i++) {
      const angle = Math.PI + (Math.PI * (i + 0.5)) / 10;
      const r = age * (70 + (i % 3) * 25);
      dot(to.x + Math.cos(angle) * r, to.y + Math.sin(angle) * r * 0.9 + age * age * 160, 2, 0x5e3a22, 1 - age / 0.75);
    }
  }

  /** Jato do lança-chamas: labaredas que saem da ponta, abrem e sobem. */
  private drawFlames(dot: Dot, from: Point, line: Point, side: Point, t: number, far: number): void {
    for (let i = 0; i < 90; i++) {
      const age = t - i * 0.0055;
      if (age < 0) continue;
      const d = age * FLAME_SPEED;
      if (d > far) continue;
      const k = d / far;
      const sway = Math.sin(i * 1.7 + t * 30) * k * 9;
      dot(from.x + line.x * d + side.x * sway, from.y + line.y * d + side.y * sway - k * k * 8, 2 + Math.floor(k * 7), k < 0.25 ? 0xfff0a8 : k < 0.6 ? 0xffa632 : 0xd8501c, 0.9 - k * 0.4);
    }
  }

  /** Casa sob o cursor, o caminho até ela e o boneco escolhido. */
  private drawMarks(): void {
    const g = this.marks.clear();
    const { unit } = this.field;
    const fill = (t: Tile, color: number, alpha: number, inset = 6) => g.fillStyle(color, alpha).fillPoints(this.diamond(t, inset), true);
    const at = campToScreen(unit.x, unit.y);
    g.lineStyle(2, 0xf2c14e, 0.95).strokeEllipse(at.x, at.y, 40, 20);
    this.price.setVisible(false);
    if (this.field.busy && !unit.path.length) return;
    if (this.field.busy) {
      // Andando: o caminho fica pintado até o último quadrado, a partir do que ele está pisando.
      const from = { tx: unit.path[0].tx - Math.sign(Math.round((unit.path[0].tx - unit.x) * 1000)), ty: unit.path[0].ty - Math.sign(Math.round((unit.path[0].ty - unit.y) * 1000)) };
      return this.drawPath(g, from, unit.path, 0xffffff);
    }
    const p = this.input.activePointer;
    const t = this.tileAt(p);
    if (!this.pointerIn || !this.field.inside(t) || p.isDown) return;
    if (this.field.aiming) return this.drawTarget(g, unit, this.targetAt(p), p);
    const route = this.field.route(unit, t);
    if (!route) {
      if (!this.field.free(t, unit)) fill(t, 0xc8412c, 0.3);
      return;
    }
    const ok = this.field.affords(unit, route);
    this.drawPath(g, BattleField.tileOf(unit), route, ok ? 0xffffff : 0xc8412c);
    this.showPrice(p, ok ? `${this.field.cost(route)} AP` : `${this.field.cost(route)} AP (tem ${unit.ap})`, ok);
  }

  /** Mirando: o alvo em vermelho, a linha até ele e o custo do tiro. */
  private drawTarget(g: Phaser.GameObjects.Graphics, unit: Unit, t: Tile, p: Phaser.Input.Pointer): void {
    const me = BattleField.tileOf(unit);
    if (me.tx === t.tx && me.ty === t.ty) return;
    const [from, to] = [campToScreen(me.tx, me.ty), campToScreen(t.tx, t.ty)];
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    g.fillStyle(0xc8412c, 0.8);
    for (let i = 20; i < far - 12; i += 10) g.fillRect(Math.round(from.x + ((to.x - from.x) * i) / far) - 1, Math.round(from.y + ((to.y - from.y) * i) / far) - 1, 3, 2);
    g.fillStyle(0xc8412c, 0.35).fillPoints(this.diamond(t, 2), true);
    g.lineStyle(2, 0xc8412c, 0.95).strokePoints(this.diamond(t, 6), true);
    const ok = this.field.reaches(t);
    this.showPrice(p, ok ? `Atacar: ${this.field.shooting!.ap} AP` : 'Fora de alcance', ok);
  }

  private showPrice(p: Phaser.Input.Pointer, text: string, ok: boolean): void {
    const cam = this.cameras.main;
    const at = cam.getWorldPoint(p.x, p.y);
    const scale = (window.devicePixelRatio || 1) / cam.zoom;
    this.price
      .setText(text)
      .setPosition(at.x + 18 * scale, at.y + 4 * scale)
      .setScale(scale)
      .setColor(ok ? '#1c1410' : '#a3271a')
      .setVisible(true);
  }

  private tileAt(p: Phaser.Input.Pointer): Tile {
    const at = this.cameras.main.getWorldPoint(p.x, p.y);
    const { tx, ty } = screenToCamp(at.x, at.y);
    return { tx: Math.round(tx), ty: Math.round(ty) };
  }

  /** Outro boneco sob o cursor, do pé à cabeça; entre dois, o que está na frente. */
  private otherAt(p: Phaser.Input.Pointer): number | null {
    const at = this.cameras.main.getWorldPoint(p.x, p.y);
    const hit = this.field.units
      .map((u, i) => ({ i, ...campToScreen(u.x, u.y) }))
      .filter(({ i, x, y }) => i !== this.field.selected && Math.abs(at.x - x) < 14 && at.y < y + 6 && at.y > y - 60)
      .sort((a, b) => b.y - a.y)[0];
    return hit?.i ?? null;
  }

  /** Alvo do tiro: a casa do boneco sob o cursor, e não a que fica atrás da cabeça dele. */
  private targetAt(p: Phaser.Input.Pointer): Tile {
    const other = this.otherAt(p);
    return other === null ? this.tileAt(p) : BattleField.tileOf(this.field.units[other]);
  }

  private click(p: Phaser.Input.Pointer): void {
    if (this.field.aiming) {
      this.field.shoot(this.targetAt(p));
      return;
    }
    const other = this.otherAt(p);
    if (other !== null) return this.field.select(other);
    this.field.moveTo(this.tileAt(p));
  }
}
