import Phaser from 'phaser';
import { BattleField, HALF, OBSTACLES, getActiveBattle, type Tile } from '../battle/field';
import { campToScreen, screenToCamp } from '../camp/layout';
import { sharedCharacterSprites, type CharacterSprites } from '../characters/sprites';
import { pixelShadowTexture } from './drawing';
import { DEPTH, IsoScene } from './IsoScene';

const key = (i: number) => `batalha-${i}`;
/** Quadros por segundo: o andar combina com a velocidade do passo; parado é a respiração do acampamento. */
const FPS = { andando: 10, parado: 6 };
/** Folga de areia em volta do campo, em pixels da arte. */
const MARGIN = 160;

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
    this.units = this.field.units.map((u, i) => {
      const { frameWidth, frameHeight } = sprites.animation(u.look.body, 'parado');
      if (this.textures.exists(key(i))) this.textures.remove(key(i));
      this.textures.createCanvas(key(i), frameWidth, frameHeight);
      return { body: this.add.image(0, 0, key(i)), shadow: this.add.image(0, 0, pixelShadowTexture(this, 26, 10)).setDepth(DEPTH.shadow), drawn: '' };
    });
  }

  private drawUnit(i: number): void {
    const view = this.units[i];
    if (!view || !this.sprites) return;
    const u = this.field.units[i];
    const { x, y } = campToScreen(u.x, u.y);
    view.body.setPosition(x, y).setDepth(y);
    view.shadow.setPosition(x + 1, y);
    const move = u.path.length ? 'andando' : 'parado';
    const { anim, frozen } = this.sprites.stance(u.look.body, move, u.hands);
    const info = this.sprites.animation(u.look.body, anim);
    const frame = frozen ? 0 : Math.floor(u.time * FPS[move]) % info.frames;
    const drawn = `${anim}-${u.dir}-${frame}-${u.hands}`;
    if (drawn === view.drawn) return;
    view.drawn = drawn;
    const foot = info.footY ?? info.frameHeight;
    const tex = this.textures.get(key(i)) as Phaser.Textures.CanvasTexture;
    tex.context.clearRect(0, 0, info.frameWidth, info.frameHeight);
    this.sprites.draw(tex.context, u.look, anim, u.dir, frame, info.frameWidth / 2, foot, 1, undefined, u.hands);
    tex.refresh();
    view.body.setOrigin(0.5, foot / info.frameHeight);
  }

  /** Casa sob o cursor, o caminho até ela e o boneco escolhido. */
  private drawMarks(): void {
    const g = this.marks.clear();
    const { unit } = this.field;
    const fill = (t: Tile, color: number, alpha: number, inset = 6) => g.fillStyle(color, alpha).fillPoints(this.diamond(t, inset), true);
    const at = campToScreen(unit.x, unit.y);
    g.lineStyle(2, 0xf2c14e, 0.95).strokeEllipse(at.x, at.y, 40, 20);
    this.price.setVisible(false);
    if (this.field.busy) {
      // Andando: o caminho fica pintado até o último quadrado, a partir do que ele está pisando.
      const from = { tx: unit.path[0].tx - Math.sign(Math.round((unit.path[0].tx - unit.x) * 1000)), ty: unit.path[0].ty - Math.sign(Math.round((unit.path[0].ty - unit.y) * 1000)) };
      return this.drawPath(g, from, unit.path, 0xffffff);
    }
    const p = this.input.activePointer;
    const t = this.tileAt(p);
    if (!this.pointerIn || !this.field.inside(t) || p.isDown) return;
    const route = this.field.route(unit, t);
    if (!route) {
      if (!this.field.free(t, unit)) fill(t, 0xc8412c, 0.3);
      return;
    }
    const ok = this.field.affords(unit, route);
    this.drawPath(g, BattleField.tileOf(unit), route, ok ? 0xffffff : 0xc8412c);
    const cam = this.cameras.main;
    const at2 = cam.getWorldPoint(p.x, p.y);
    const scale = (window.devicePixelRatio || 1) / cam.zoom;
    this.price
      .setText(ok ? `${this.field.cost(route)} AP` : `${this.field.cost(route)} AP (tem ${unit.ap})`)
      .setPosition(at2.x + 18 * scale, at2.y + 4 * scale)
      .setScale(scale)
      .setColor(ok ? '#1c1410' : '#a3271a')
      .setVisible(true);
  }

  private tileAt(p: Phaser.Input.Pointer): Tile {
    const at = this.cameras.main.getWorldPoint(p.x, p.y);
    const { tx, ty } = screenToCamp(at.x, at.y);
    return { tx: Math.round(tx), ty: Math.round(ty) };
  }

  private click(p: Phaser.Input.Pointer): void {
    const at = this.cameras.main.getWorldPoint(p.x, p.y);
    // O boneco vale do pé à cabeça; entre dois, o que está na frente.
    const hit = this.field.units
      .map((u, i) => ({ i, ...campToScreen(u.x, u.y) }))
      .filter(({ x, y }) => Math.abs(at.x - x) < 14 && at.y < y + 6 && at.y > y - 60)
      .sort((a, b) => b.y - a.y)[0];
    if (hit && hit.i !== this.field.selected) return this.field.select(hit.i);
    this.field.moveTo(this.tileAt(p));
  }
}
