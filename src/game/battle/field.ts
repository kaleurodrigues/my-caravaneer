import { CLOTH_COLORS, HAIR_COLORS, SKIN_TONES, type Appearance } from '../characters/appearance';
import type { Direction8 } from '../characters/sprites';

/**
 * Campo de batalha de teste (menu Dev): bonecos que andam por turnos, de quadrado em quadrado, num mapa
 * isométrico, como no Caravaneer. Cada quadrado custa pontos de ação (AP), que voltam ao encerrar o turno.
 * Nenhuma regra aqui depende da tela. O tiro é só o gesto: ainda não há inimigos, acerto nem dano.
 */

/** Casas de cada lado do centro: o campo tem 2 × HALF + 1 casas em cada direção. */
export const HALF = 7;
/** Casas por segundo na velocidade 1, no ritmo do passo do PixelLab (8 quadros a 10 por segundo). */
export const WALK_SPEED = 1.4;

/** AP de cada boneco por turno, como na imagem do Caravaneer que serve de referência. */
export const TURN_AP = 20;
/** AP para andar um quadrado. */
export const STEP_AP = 1;

/** Como cada arma ataca: o custo em AP e o que sai dela. Os números são do teste, à espera das regras do combate. */
export interface Shooting {
  ap: number;
  /** Tiro de pólvora, virote que se vê voando, golpe, jato de fogo ou projétil que explode no alvo. */
  effect: 'polvora' | 'virote' | 'golpe' | 'fogo' | 'explosivo';
  /** Quantos pontos da arte o coice empurra o boneco para trás; negativo, ele avança no golpe. */
  kick: number;
  /** Até quantas casas alcança; sem ele, o campo todo. */
  reach?: number;
  /** Quantos tiros saem de uma vez. */
  burst?: number;
  /** Jogada com a mão: usa o gesto do golpe. */
  thrown?: boolean;
}
const powder = (ap: number, kick: number, burst?: number): Shooting => ({ ap, effect: 'polvora', kick, burst });
const bolt = (ap: number): Shooting => ({ ap, effect: 'virote', kick: 1 });
const hit = (ap: number): Shooting => ({ ap, effect: 'golpe', reach: 1, kick: -5 });
const thrown = (ap: number): Shooting => ({ ap, effect: 'explosivo', kick: -4, thrown: true });
export const SHOOTING: Record<string, Shooting> = {
  ...{ 'faca-pequena': hit(3), 'faca-grande': hit(3), 'soco-ingles': hit(3) },
  ...{ cano: hit(4), 'pe-de-cabra': hit(4), martelo: hit(4), taco: hit(4), 'maca-osso': hit(4), 'maca-medieval': hit(4), 'maca-espinhos': hit(4) },
  ...{ cutelo: hit(4), facao: hit(4), machadinha: hit(4), 'machadinha-ritual': hit(4), cimitarra: hit(4), dao: hit(4), 'espada-longa': hit(4), katana: hit(4) },
  ...{ 'porrete-grande': hit(6), marreta: hit(6), 'machado-bombeiro': hit(6) },
  ...{ 'besta-de-mao': bolt(5), besta: bolt(6), 'besta-de-precisao': bolt(7) },
  ...{ 'luger-p08': powder(5, 2), 'glock-17': powder(5, 2), 'colt-python': powder(5, 3), 'sw-500': powder(6, 4) },
  ...{ 'cano-serrado': powder(5, 5), 'izh-18': powder(6, 4), 'winchester-21': powder(6, 4), 'remington-870': powder(6, 4), 'aa-12': powder(7, 3, 3) },
  ...{ 'mosin-nagant': powder(6, 3), smle: powder(6, 3), 'm1-garand': powder(6, 3), m21: powder(7, 3), dragunov: powder(7, 3), 'steyr-hs50': powder(9, 6) },
  ...{ akm: powder(7, 2, 3), m16: powder(7, 2, 3), 'fn-fal': powder(7, 2, 3), uzi: powder(6, 1, 4), 'fn-p90': powder(6, 1, 5) },
  ...{ 'mg-42': powder(9, 2, 6), 'm-134': powder(10, 2, 6) },
  'lanca-chamas': { ap: 7, effect: 'fogo', kick: 1, reach: 4 },
  'm32-mgl': { ap: 8, effect: 'explosivo', kick: 3 },
  'm1-bazooka': { ap: 9, effect: 'explosivo', kick: 4 },
  ...{ 'coquetel-molotov': thrown(5), m67: thrown(5) },
};
/** Intervalo entre os tiros de uma rajada, em segundos. */
export const BURST_GAP = 0.08;

/** Tempos do disparo, em segundos: levantar a arma, firmar a mira, atirar, segurar e baixar. */
export const SHOT = { raise: 0.3, fire: 0.6, lower: 1.15, end: 1.4, kick: 0.28 };
/** Tempos do golpe de arma branca: a arma já começa erguida e desce de uma vez. */
export const BLOW: typeof SHOT = { raise: 0, fire: 0.32, lower: 0.62, end: 0.75, kick: 0.24 };
/** O que explode demora mais: o projétil voa, e a explosão se abre. */
const LONG = { ...SHOT, end: 2.3 };
const THROW = { ...BLOW, end: 2.1 };
export const timesOf = (s: Shooting) => (s.effect === 'golpe' ? BLOW : s.thrown ? THROW : s.effect === 'explosivo' ? LONG : SHOT);
/** Quadro do golpe: erguido até a hora do acerto, e o acerto dali em diante. */
export const blowFrame = (time: number): number => (time < BLOW.fire ? 0 : 1);
/** Quadro da mira num instante do disparo: sobe pelos `frames` quadros, segura no último e volta. */
export function shotFrame(time: number, frames: number): number {
  const step = SHOT.raise / frames;
  const up = Math.floor(time / step + 1e-6);
  const down = frames - 1 - Math.floor((time - SHOT.lower) / ((SHOT.end - SHOT.lower) / frames) + 1e-6);
  return Math.max(0, Math.min(frames - 1, up, time < SHOT.lower ? frames - 1 : down));
}
/** Força do coice num instante do disparo: 1 na hora do tiro, voltando a 0. */
export const shotKick = (time: number, times = SHOT): number => {
  const t = (time - times.fire) / times.kick;
  return t < 0 || t >= 1 ? 0 : (1 - t) ** 2;
};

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

/** A direção mais próxima para olhar uma casa a (dx, dy) de distância. */
export function facing(dx: number, dy: number): Direction8 {
  const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return directionOf(Math.round(Math.cos(angle)), Math.round(Math.sin(angle)))!;
}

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
  /** Disparo em andamento. */
  shot?: { target: Tile; time: number };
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
    { name: 'Homem desarmado', look: look('masculino', 'curto', 2, 4, 4, 7), hands: null, x: 3, y: -1, dir: 'south-west', ap: TURN_AP, path: [], time: 0 },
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
  /** O próximo clique atira em vez de andar. */
  aiming = false;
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

  /** Se algum boneco ainda está andando ou atirando: até ele parar, não se dá outra ordem. */
  get busy(): boolean {
    return this.units.some((u) => u.path.length > 0 || u.shot);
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
    this.aiming = false;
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

  /** O disparo do boneco escolhido, se a arma dele atira. */
  get shooting(): Shooting | null {
    return (this.unit.hands && SHOOTING[this.unit.hands]) || null;
  }

  /** Se dá para atirar agora: parado, com arma e com AP. */
  get canShoot(): boolean {
    return !this.busy && !!this.shooting && (this.freeAp || this.unit.ap >= this.shooting.ap);
  }

  /** Se a arma do boneco escolhido alcança a casa. Contam as oito casas em volta como uma de distância. */
  reaches(t: Tile): boolean {
    const at = BattleField.tileOf(this.unit);
    return Math.max(Math.abs(t.tx - at.tx), Math.abs(t.ty - at.ty)) <= (this.shooting?.reach ?? Infinity);
  }

  setAiming(on: boolean): void {
    this.aiming = on && this.canShoot;
    this.notify();
  }

  /** Atira para uma casa: vira para ela e gasta os AP da arma. */
  shoot(target: Tile): boolean {
    const u = this.unit;
    const from = BattleField.tileOf(u);
    if (!this.canShoot || !this.inside(target) || same(from, target) || !this.reaches(target)) return false;
    if (!this.freeAp) u.ap -= this.shooting!.ap;
    u.dir = facing(target.tx - from.tx, target.ty - from.ty);
    u.shot = { target, time: 0 };
    this.aiming = this.canShootAgain();
    this.notify();
    return true;
  }

  /** Continua mirando depois do tiro só enquanto houver AP para outro. */
  private canShootAgain(): boolean {
    return this.freeAp || this.unit.ap >= this.shooting!.ap;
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
    if (this.busy) return;
    u.dir = TURN[(TURN.indexOf(u.dir) + step + TURN.length) % TURN.length];
    this.notify();
  }

  setHands(hands: string | null): void {
    if (this.busy) return;
    this.unit.hands = hands;
    this.aiming = false;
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
      if (u.shot) {
        u.shot.time += seconds * this.speed;
        if (u.shot.time >= timesOf(SHOOTING[u.hands!]).end) {
          u.shot = undefined;
          u.time = 0;
          changed = true;
        }
      }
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
