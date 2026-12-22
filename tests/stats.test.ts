import { ATTRIBUTES } from '../src/game/characters/attributes';
import { changeDraft, emptyAllocation, levelOf, pointsAvailable, xpForLevel, xpGain } from '../src/game/characters/progress';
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

  it('perícia começa em 2 × principal + secundário, e os pontos ganhos somam', () => {
    const m = { attributes: attrs(8, 6, 2, 4) };
    expect(skillOf(m, 'rifles')).toBe(8);
    expect(skillOf(m, 'contusao')).toBe(22);
    expect(skillOf({ ...m, skills: { rifles: 41 } }, 'rifles')).toBe(49);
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
    // Cada um gasta 2.000 calorias (3.500 por kg) e 2,4 L; o glutão e o sedento, metade a mais.
    expect(day.food).toBeCloseTo((2.5 * 2000) / 3500);
    expect(day.water).toBeCloseTo(2.5 * 2.4);
  });

  it('cada nível custa 100 a mais e dá 10 pontos de perícia; atributo só a cada 4', () => {
    expect([1, 2, 3, 5].map(xpForLevel)).toEqual([0, 100, 300, 1000]);
    const m = (xp: number) => ({ attributes: attrs(4, 4, 8, 4), xp });
    expect([0, 99, 100, 299, 300].map((x) => levelOf(m(x)))).toEqual([1, 1, 2, 2, 3]);
    expect(pointsAvailable(m(0))).toEqual({ attribute: 0, skill: 0 });
    expect(pointsAvailable(m(xpForLevel(8)))).toEqual({ attribute: 2, skill: 70 });
  });

  it('Astúcia acelera a experiência e Cabeça-dura freia', () => {
    expect(xpGain({ attributes: attrs(4, 4, 8, 4) }, 100)).toBe(120);
    expect(xpGain({ attributes: attrs(4, 4, 8, 4), drawback: 'cabeca-dura' }, 100)).toBe(90);
  });

  it('não deixa passar do máximo nem gastar ponto que não tem', () => {
    const m = { attributes: attrs(4, 4, 10, 2), xp: xpForLevel(4), drawback: 'miope' as const, skills: { visao: 7 } };
    let d = changeDraft(m, emptyAllocation(), 'skills', 'visao', 1);
    expect(d.skills.visao).toBe(1);
    d = changeDraft(m, d, 'skills', 'visao', 1);
    expect(d.skills.visao).toBe(1); // Míope: Visão para em 30
    expect(changeDraft(m, d, 'attributes', 'pontaria', 1)).toBe(d); // já está em 10
    expect(changeDraft(m, d, 'skills', 'rifles', -1)).toBe(d);
  });

  it('peso acima da carga pessoal tira 1 AP a cada 10% de excesso', () => {
    const heavy = { tronco: 'armadura-sucata', pernas: 'calca-lona', maos: 'rifle-sucata' }; // 11 kg
    const ap = (vigor: number, drawback?: 'costas-ruins') => statusOf({ attributes: attrs(vigor, 4, 4, 4), equipment: heavy, drawback }, 'ap').max;
    expect(ap(1)).toBe(8); // limite 13
    expect(ap(3, 'costas-ruins')).toBe(8); // limite 11, justo
    expect(ap(2, 'costas-ruins')).toBe(4); // limite 8: 37,5% acima
    expect(ap(1, 'costas-ruins')).toBe(1); // limite 5: nunca menos de 1 AP
  });
});
