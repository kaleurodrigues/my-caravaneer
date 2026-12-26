import { CLOTH_COLORS, HAIR_COLORS, SKIN_TONES, type Appearance } from '../characters/appearance';
import type { Direction8 } from '../characters/sprites';

/**
 * Campo de batalha de teste (menu Dev): bonecos que andam por turnos, de quadrado em quadrado, num mapa
 * isométrico, como no Caravaneer. Cada quadrado custa pontos de ação (AP), que voltam ao encerrar o turno.
 * Nenhuma regra aqui depende da tela. Inimigos e ataques ainda não existem.
 */

/** Casas de cada lado do centro: o campo tem 2 × HALF + 1 casas em cada direção. */
export const HALF = 7;
/** Casas por segundo na velocidade 1, no ritmo do passo do PixelLab (8 quadros a 10 por segundo). */
export const WALK_SPEED = 1.4;

/** AP de cada boneco por turno, como na imagem do Caravaneer que serve de referência. */
export const TURN_AP = 20;
/** AP para andar um quadrado. */
export const STEP_AP = 1;

export interface Tile {
  tx: number;
  ty: number;
}

export interface Obstacle extends Tile {
  art: string;
}

export const OBSTACLES: readonly Obstacle[] = [
  { art: 'pedra-0', tx: -3, ty: -2 },
  { art: 'pedra-1', tx: 2, ty: 3 },
  { art: 'pedra-0', tx: 5, ty: -4 },
  { art: 'arbusto', tx: -5, ty: 3 },
  { art: 'arbusto', tx: 1, ty: -5 },
  { art: 'arbusto', tx: 4, ty: 5 },
  { art: 'tronco', tx: -1, ty: 5 },
  { art: 'pedra-1', tx: -5, ty: -5 },
];

/** As 8 direções, no sentido horário a partir do sul, e o passo de casa que vai para cada uma na tela. */
export const TURN: readonly Direction8[] = ['south', 'south-west', 'west', 'north-west', 'north', 'north-east', 'east', 'south-east'];
const STEP: Record<Direction8, readonly [number, number]> = {
  south: [1, 1],
  'south-west': [0, 1],
  west: [-1, 1],
  'north-west': [-1, 0],
  north: [-1, -1],
  'north-east': [0, -1],
  east: [1, -1],
  'south-east': [1, 0],
};
export const directionOf = (dx: number, dy: number): Direction8 | undefined => TURN.find((d) => STEP[d][0] === Math.sign(dx) && STEP[d][1] === Math.sign(dy));

export interface Unit {
  name: string;
  look: Appearance;
  /** Arma nas mãos: opção da camada `maos` no manifesto dos personagens. */
  hands: string | null;
  /** Onde está, em casas; com fração no meio de um passo. */
  x: number;
  y: number;
  dir: Direction8;
  /** Pontos de ação que sobram neste turno. */
  ap: number;
  /** Casas que faltam percorrer. */
  path: Tile[];
  /** Tempo da animação atual, em segundos. */
  time: number;
}

const look = (body: Appearance['body'], hair: string, skin: number, tone: number, shirt: number, pants: number): Appearance => ({
  body,
  hair,
  beard: null,
  skin: SKIN_TONES[skin],
  hairColor: HAIR_COLORS[tone],
  shirtColor: CLOTH_COLORS[shirt],
  pantsColor: CLOTH_COLORS[pants],
});

/** Os passos permitidos: pelos lados do quadrado ou, no teste das 8 direções, também pelas quinas. */
const SIDES = Object.values(STEP).filter(([dx, dy]) => !dx || !dy);

const same = (a: Tile, b: Tile) => a.tx === b.tx && a.ty === b.ty;

export class BattleField {
  readonly units: Unit[] = [
    { name: 'Homem com a Mosin', look: look('masculino', 'curto', 3, 1, 0, 0), hands: 'mosin-nagant', x: 0, y: 0, dir: 'south', ap: TURN_AP, path: [], time: 0 },
    { name: 'Homem com a besta', look: look('masculino', 'curto', 5, 0, 2, 5), hands: 'besta', x: -3, y: 1, dir: 'south-east', ap: TURN_AP, path: [], time: 0 },
    { name: 'Mulher', look: look('feminino', 'rabo', 2, 3, 4, 7), hands: null, x: 3, y: -1, dir: 'south-west', ap: TURN_AP, path: [], time: 0 },
  ];
  selected = 0;
  /** Multiplica a velocidade do passo e a da animação juntas, para o pé não escorregar. */
  speed = 1;
  grid = true;
  turn = 1;
  /** Só para testar: andar sem gastar AP. */
  freeAp = false;
  /** Só para testar: andar também na diagonal do quadrado, para ver as 8 direções. */
  diagonals = false;
  private listeners = new Set<() => void>();

  get unit(): Unit {
    return this.units[this.selected];
  }

  /** Casa em que o boneco está, ou a que está pisando no meio do passo. */
  static tileOf(u: Unit): Tile {
    return { tx: Math.round(u.x), ty: Math.round(u.y) };
  }

  inside({ tx, ty }: Tile): boolean {
    return Math.abs(tx) <= HALF && Math.abs(ty) <= HALF;
  }

  /** Se um boneco pode pisar na casa: dentro do campo, sem obstáculo e sem outro boneco (nem o destino de outro). */
  free(t: Tile, mover: Unit): boolean {
    if (!this.inside(t) || OBSTACLES.some((o) => same(o, t))) return false;
    return !this.units.some((u) => u !== mover && (same(BattleField.tileOf(u), t) || (u.path.length > 0 && same(u.path[u.path.length - 1], t))));
  }

  /** Se algum boneco ainda está andando: até ele parar, não se dá outra ordem. */
  get busy(): boolean {
    return this.units.some((u) => u.path.length > 0);
  }

  /** Quanto custa um caminho, em AP. */
  cost(path: Tile[]): number {
    return path.length * STEP_AP;
  }

  /** Se o boneco tem AP para o caminho inteiro. */
  affords(u: Unit, path: Tile[]): boolean {
    return this.freeAp || this.cost(path) <= u.ap;
  }

  /** Menor caminho até a casa, com o menor número de curvas e sem cortar a quina dos obstáculos. Sem saída, null. */
  route(u: Unit, to: Tile): Tile[] | null {
    const from = BattleField.tileOf(u);
    if (!this.free(to, u) || same(from, to)) return null;
    const key = (t: Tile) => `${t.tx},${t.ty}`;
    const cost = new Map([[key(from), 0]]);
    const back = new Map<string, Tile>();
    const open: Tile[] = [from];
    while (open.length) {
      open.sort((a, b) => cost.get(key(a))! - cost.get(key(b))!);
      const at = open.shift()!;
      if (same(at, to)) {
        const path: Tile[] = [];
        for (let t: Tile | undefined = at; t && !same(t, from); t = back.get(key(t))) path.unshift(t);
        return path;
      }
      const before = back.get(key(at));
      for (const [dx, dy] of this.diagonals ? Object.values(STEP) : SIDES) {
        const next = { tx: at.tx + dx, ty: at.ty + dy };
        if (!this.free(next, u)) continue;
        if (dx && dy && !(this.free({ tx: at.tx + dx, ty: at.ty }, u) && this.free({ tx: at.tx, ty: at.ty + dy }, u))) continue;
        // A curva pesa quase nada: só escolhe, entre caminhos iguais, o mais reto.
        const bend = before && (at.tx - before.tx !== dx || at.ty - before.ty !== dy) ? 0.001 : 0;
        const total = cost.get(key(at))! + Math.hypot(dx, dy) + bend;
        if (total >= (cost.get(key(next)) ?? Infinity) - 1e-9) continue;
        cost.set(key(next), total);
        back.set(key(next), at);
        open.push(next);
      }
    }
    return null;
  }

  select(i: number): void {
    if (!this.units[i] || this.busy) return;
    this.selected = i;
    this.notify();
  }

  /** Manda o boneco escolhido andar, se ele tiver AP para o caminho todo. O AP sai a cada quadrado pisado. */
  moveTo(to: Tile): boolean {
    const u = this.unit;
    const path = this.busy ? null : this.route(u, to);
    if (!path || !this.affords(u, path)) return false;
    u.path = path;
    u.time = 0;
    this.notify();
    return true;
  }

  /** Passa para o próximo turno: todos recuperam os AP. */
  endTurn(): boolean {
    if (this.busy) return false;
    this.turn += 1;
    for (const u of this.units) u.ap = TURN_AP;
    this.notify();
    return true;
  }

  setFreeAp(on: boolean): void {
    this.freeAp = on;
    this.notify();
  }

  setDiagonals(on: boolean): void {
    this.diagonals = on;
    this.notify();
  }

  /** Vira o boneco parado: +1 no sentido horário. */
  face(step: 1 | -1): void {
    const u = this.unit;
    if (u.path.length) return;
    u.dir = TURN[(TURN.indexOf(u.dir) + step + TURN.length) % TURN.length];
    this.notify();
  }

  setHands(hands: string | null): void {
    this.unit.hands = hands;
    this.notify();
  }

  setSpeed(speed: number): void {
    this.speed = speed;
    this.notify();
  }

  setGrid(on: boolean): void {
    this.grid = on;
    this.notify();
  }

  tick(seconds: number): void {
    let changed = false;
    for (const u of this.units) {
      u.time += seconds * (u.path.length ? this.speed : 1);
      let left = seconds * WALK_SPEED * this.speed;
      while (left > 0 && u.path.length) {
        const { tx, ty } = u.path[0];
        const [dx, dy] = [tx - u.x, ty - u.y];
        const far = Math.hypot(dx, dy);
        // O sinal vem arredondado, para um resto de conta não virar o boneco.
        u.dir = directionOf(Math.round(dx * 1000), Math.round(dy * 1000)) ?? u.dir;
        if (far > left) {
          u.x += (dx / far) * left;
          u.y += (dy / far) * left;
          break;
        }
        left -= far;
        u.x = tx;
        u.y = ty;
        u.path.shift();
        if (!this.freeAp) u.ap = Math.max(0, u.ap - STEP_AP);
        if (!u.path.length) u.time = 0;
        changed = true;
      }
    }
    if (changed) this.notify();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const l of this.listeners) l();
  }
}

let active: BattleField | null = null;
export const setActiveBattle = (f: BattleField | null) => {
  active = f;
};
export const getActiveBattle = () => active;
