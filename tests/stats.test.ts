import { ATTRIBUTES } from '../src/game/characters/attributes';
import { extraPerDay } from '../src/game/characters/traits';
import { consumption } from '../src/game/world/supplies';
import { SKILLS, carryLimit, skillOf, statusOf } from '../src/game/characters/stats';

const attrs = (vigor: number, reflexos: number, pontaria: number, astucia: number) => ({ vigor, reflexos, pontaria, astucia });

describe('status e perícias', () => {
  it('saúde, AP e carga seguem os atributos', () => {
    const at = (n: number) => {
      const a = attrs(n, n, n, n);
      return [statusOf({ attributes: a }, 'saude').max, statusOf({ attributes: a }, 'ap').max, carryLimit({ attributes: a })];
    };
    expect([at(1), at(5), at(10)]).toEqual([[60, 6, 13], [100, 8, 25], [150, 11, 40]]);
  });

  it('o valor atual começa cheio, a moral em 70, e nunca passa do máximo', () => {
    const m = { attributes: attrs(4, 4, 8, 4) };
    expect(statusOf(m, 'saude')).toEqual({ now: 90, max: 90 });
    expect(statusOf(m, 'moral')).toEqual({ now: 70, max: 100 });
    expect(statusOf({ ...m, status: { saude: 500 } }, 'saude').now).toBe(90);
  });

  it('perícia começa em 2 × principal + secundário, e a treinada usa o nível gravado', () => {
    const m = { attributes: attrs(8, 6, 2, 4) };
    expect(skillOf(m, 'rifles')).toBe(8);
    expect(skillOf(m, 'contusao')).toBe(22);
    expect(skillOf({ ...m, skills: { rifles: 41 } }, 'rifles')).toBe(41);
  });

  it('cada atributo é o principal de 5 ou 6 perícias', () => {
    for (const a of ATTRIBUTES) expect([5, 6]).toContain(SKILLS.filter((s) => s.main === a.id).length);
    for (const s of SKILLS) expect(s.main).not.toBe(s.second);
  });

  it('a especialidade soma 15 só na sua perícia', () => {
    const m = { attributes: attrs(4, 4, 8, 4), specialty: 'rifles' as const };
    expect([skillOf(m, 'rifles'), skillOf(m, 'pistolas')]).toEqual([35, 20]);
  });

  it('cada desvantagem mexe só no que promete', () => {
    const attributes = attrs(4, 4, 10, 10);
    expect(statusOf({ attributes, drawback: 'fragil' }, 'saude')).toEqual({ now: 70, max: 70 });
    expect(statusOf({ attributes, drawback: 'lento' }, 'ap').max).toBe(7);
    expect(statusOf({ attributes, drawback: 'pessimista' }, 'moral').now).toBe(50);
    expect(carryLimit({ attributes, drawback: 'costas-ruins' })).toBe(14);
    expect(skillOf({ attributes, drawback: 'miope', specialty: 'visao' }, 'visao')).toBe(30);
    expect(statusOf({ attributes, drawback: 'lento' }, 'saude').max).toBe(90);
  });

  it('sedento e glutão gastam mais suprimentos', () => {
    const day = consumption(24, 2, 0, extraPerDay([{ drawback: 'sedento' }, { drawback: 'glutao' }]));
    expect([day.food, day.water]).toEqual([2.5, 10]);
  });
});
