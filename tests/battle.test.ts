import { readFileSync } from 'node:fs';
import { BLOW, BattleField, HALF, OBSTACLES, SHOOTING, SHOT, TURN, TURN_AP, blowFrame, directionOf, facing, shotFrame, shotKick } from '../src/game/battle/field';
import { campToScreen } from '../src/game/camp/layout';
import { ITEMS } from '../src/game/items/items';
import { CharacterSprites, type CharacterManifest } from '../src/game/characters/sprites';

const run = (f: BattleField, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) f.tick(1 / 60);
};

describe('campo de batalha de teste', () => {
  it('cada passo vira o boneco para onde ele vai na tela', () => {
    const angle = { east: 0, 'south-east': 1, south: 2, 'south-west': 3, west: 4, 'north-west': 5, north: 6, 'north-east': 7 };
    for (const [dx, dy] of [[1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0]]) {
      const { x, y } = campToScreen(dx, dy);
      // A tela achata a altura pela metade: desfaz isso antes de medir o ângulo.
      const turn = (Math.round(Math.atan2(y * 2, x) / (Math.PI / 4)) + 8) % 8;
      expect(angle[directionOf(dx, dy)!]).toBe(turn);
    }
  });

  it('anda até a casa, desviando dos obstáculos, e para lá', () => {
    const f = new BattleField();
    expect(f.moveTo({ tx: -4, ty: -3 })).toBe(true);
    const blocked = (t: { tx: number; ty: number }) => OBSTACLES.some((o) => o.tx === t.tx && o.ty === t.ty);
    expect(f.unit.path.some(blocked)).toBe(false);
    run(f, 14);
    expect([f.unit.x, f.unit.y, f.unit.path.length]).toEqual([-4, -3, 0]);
  });

  it('não vai para obstáculo, fora do campo nem para cima de outro boneco', () => {
    const f = new BattleField();
    expect(f.moveTo(OBSTACLES[0])).toBe(false);
    expect(f.moveTo({ tx: HALF + 1, ty: 0 })).toBe(false);
    expect(f.moveTo({ tx: f.units[2].x, ty: f.units[2].y })).toBe(false);
  });

  it('anda pelos lados do quadrado, no caminho mais reto, e cada quadrado custa 1 AP', () => {
    const f = new BattleField();
    const path = f.route(f.unit, { tx: 1, ty: 4 })!;
    expect(path).toHaveLength(5);
    let last = { tx: 0, ty: 0 };
    let bends = 0;
    let was = '';
    for (const t of path) {
      const [dx, dy] = [t.tx - last.tx, t.ty - last.ty];
      expect(Math.abs(dx) + Math.abs(dy)).toBe(1);
      if (was && was !== `${dx},${dy}`) bends++;
      was = `${dx},${dy}`;
      last = t;
    }
    expect(bends).toBe(1);
    expect(f.moveTo({ tx: 1, ty: 4 })).toBe(true);
    run(f, 6);
    expect(f.unit.ap).toBe(TURN_AP - 5);
  });

  it('sem AP para o caminho inteiro não anda, e encerrar o turno devolve os AP de todos', () => {
    const f = new BattleField();
    f.unit.ap = 3;
    f.units[1].ap = 0;
    expect(f.moveTo({ tx: 0, ty: 4 })).toBe(false);
    expect(f.moveTo({ tx: 0, ty: 3 })).toBe(true);
    // Andando, não se troca de boneco, não se muda a ordem nem se encerra o turno.
    f.select(1);
    expect([f.selected, f.moveTo({ tx: 1, ty: 0 }), f.endTurn()]).toEqual([0, false, false]);
    run(f, 5);
    expect(f.unit.ap).toBe(0);
    expect(f.moveTo({ tx: 0, ty: 4 })).toBe(false);
    expect(f.endTurn()).toBe(true);
    expect([f.turn, ...f.units.map((u) => u.ap)]).toEqual([2, TURN_AP, TURN_AP, TURN_AP]);
  });

  it('no teste das diagonais corta caminho, sem passar pela quina de um obstáculo', () => {
    const f = new BattleField();
    f.setDiagonals(true);
    expect(f.route(f.unit, { tx: 0 - 2, ty: -2 })).toHaveLength(2);
    // A pedra em (-3, -2) impede passar de (-2, -2) direto para (-3, -3).
    f.unit.x = f.unit.y = -2;
    expect(f.route(f.unit, { tx: -3, ty: -3 })!.length).toBeGreaterThan(1);
  });

  it('vira parado pelas 8 direções', () => {
    const f = new BattleField();
    const seen = TURN.map(() => (f.face(1), f.unit.dir));
    expect(new Set(seen).size).toBe(8);
  });

  it('atirar vira para o alvo, gasta os AP da arma e segura as outras ordens até acabar', () => {
    const f = new BattleField();
    expect([facing(3, 3), facing(5, 1), facing(0, -4), facing(-2, 2)]).toEqual(['south', 'south-east', 'north-east', 'west']);
    expect(f.shoot({ tx: 0, ty: 0 })).toBe(false);
    expect(f.shoot({ tx: 4, ty: -4 })).toBe(true);
    expect([f.unit.dir, f.unit.ap]).toEqual(['east', TURN_AP - SHOOTING['mosin-nagant'].ap]);
    expect([f.moveTo({ tx: 0, ty: 1 }), f.shoot({ tx: 1, ty: 1 }), f.endTurn()]).toEqual([false, false, false]);
    run(f, SHOT.end + 0.1);
    expect(f.busy).toBe(false);
    f.unit.ap = 5;
    expect([f.canShoot, f.shoot({ tx: 1, ty: 1 })]).toEqual([false, false]);
    f.select(2);
    expect([f.shooting, f.canShoot]).toEqual([null, false]);
  });

  it('o gesto do tiro sobe, segura a mira no disparo e baixa, com coice só depois de atirar', () => {
    const frames = Array.from({ length: 28 }, (_, i) => shotFrame((i * SHOT.end) / 28, 3));
    expect([frames[0], shotFrame(SHOT.fire, 3), shotFrame(SHOT.end, 3)]).toEqual([0, 2, 0]);
    expect(frames.every((n) => n >= 0 && n <= 2)).toBe(true);
    expect([shotKick(SHOT.fire - 0.01), shotKick(SHOT.fire), shotKick(SHOT.end)]).toEqual([0, 1, 0]);
  });

  it('o taco só alcança as casas em volta, gasta menos AP e desce na hora do acerto', () => {
    const f = new BattleField();
    f.setHands('taco');
    expect([f.reaches({ tx: 2, ty: 0 }), f.shoot({ tx: 2, ty: 0 }), f.unit.ap]).toEqual([false, false, TURN_AP]);
    expect([f.reaches({ tx: 1, ty: 1 }), f.shoot({ tx: 1, ty: 1 })]).toEqual([true, true]);
    expect([f.unit.dir, f.unit.ap]).toEqual(['south', TURN_AP - SHOOTING.taco.ap]);
    expect([blowFrame(0), blowFrame(BLOW.fire - 0.01), blowFrame(BLOW.fire)]).toEqual([0, 0, 1]);
    run(f, BLOW.end + 0.05);
    expect(f.busy).toBe(false);
  });

  it('com arma longa usa as animações dela, e o que falta fica no primeiro quadro', () => {
    const manifest = JSON.parse(readFileSync('public/sprites/personagens/manifest.json', 'utf8')) as CharacterManifest;
    const s = Object.assign(Object.create(CharacterSprites.prototype) as CharacterSprites, { manifest });
    expect(s.stance('masculino', 'andando', 'mosin-nagant')).toEqual({ anim: 'andando-arma-longa', frozen: false });
    expect(s.stance('masculino', 'parado', 'mosin-nagant')).toEqual({ anim: 'parado-arma-longa', frozen: false });
    expect(s.stance('masculino', 'andando', 'besta')).toEqual({ anim: 'andando-arma-longa', frozen: false });
    expect(s.stance('masculino', 'parado', 'besta')).toEqual({ anim: 'parado-arma-longa', frozen: false });
    expect(s.pose('masculino', 'andando', { maos: 'mosin-nagant' })).toBe('andando-arma-longa');
    expect(s.pose('masculino', 'andando')).toBe('andando');
    for (const gun of Object.keys(SHOOTING)) {
      const { effect, thrown } = SHOOTING[gun];
      const gesture = s.aim('masculino', gun);
      // Quem golpeia ou joga usa o gesto do golpe; o resto mira, com uma ou com as duas mãos.
      if (effect === 'golpe' || thrown) expect(gesture, gun).toBe('golpe-uma-mao');
      else expect(['mirando-arma-longa', 'atirando-pistola'], gun).toContain(gesture);
      if (!thrown) expect(s.muzzle('masculino', gun, 'east').x, gun).toBeGreaterThan(10);
      expect(s.muzzle('masculino', gun, 'west').x, gun).toBe(-s.muzzle('masculino', gun, 'east').x);
    }
    // Toda arma do catálogo sabe atacar no campo de teste.
    expect(Object.keys(SHOOTING).sort()).toEqual(ITEMS.filter((i) => ['arma-branca', 'arma-distancia', 'explosivo'].includes(i.kind)).map((i) => i.id).sort());
    expect(s.aim('feminino', 'besta')).toBeNull();
    expect(s.stance('masculino', 'andando', 'taco')).toEqual({ anim: 'andando', frozen: false });
    expect(s.stance('masculino', 'parado', null)).toEqual({ anim: 'parado', frozen: false });
    expect(s.stance('feminino', 'andando', 'mosin-nagant')).toEqual({ anim: 'andando', frozen: false });
  });
});
