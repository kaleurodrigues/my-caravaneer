import { defaultAppearance } from '../src/game/characters/appearance';
import { ATTRIBUTES } from '../src/game/characters/attributes';
import { changeDraft, emptyAllocation, levelOf, pointsAvailable, xpForLevel, xpGain } from '../src/game/characters/progress';
import { WorldSession } from '../src/game/world/session';
import { createNewGameState } from '../src/save/saveManager';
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

  it('save antigo com especialidade e desvantagem abre sem elas e sem efeito', () => {
    const player = { name: 'Samira', appearance: defaultAppearance('feminino', { hair: [], beard: [] }), attributes: attrs(4, 4, 8, 4), specialty: 'rifles', drawback: 'fragil' };
    const s = new WorldSession(createNewGameState(player as never), () => {});
    expect(s.members[0].appearance.body).toBe('masculino'); // a feminina está fora por enquanto
    expect(s.members[0]).not.toHaveProperty('specialty');
    expect(s.members[0]).not.toHaveProperty('drawback');
    expect([skillOf(s.members[0], 'rifles'), statusOf(s.members[0], 'saude').max]).toEqual([20, 90]);
  });

  it('cada nível custa 100 a mais e dá 10 pontos de perícia; atributo só a cada 4', () => {
    expect([1, 2, 3, 5].map(xpForLevel)).toEqual([0, 100, 300, 1000]);
    const m = (xp: number) => ({ attributes: attrs(4, 4, 8, 4), xp });
    expect([0, 99, 100, 299, 300].map((x) => levelOf(m(x)))).toEqual([1, 1, 2, 2, 3]);
    expect(pointsAvailable(m(0))).toEqual({ attribute: 0, skill: 0 });
    expect(pointsAvailable(m(xpForLevel(8)))).toEqual({ attribute: 2, skill: 70 });
  });

  it('Astúcia acelera a experiência', () => {
    expect(xpGain({ attributes: attrs(4, 4, 8, 4) }, 100)).toBe(120);
  });

  it('não deixa passar do máximo nem gastar ponto que não tem', () => {
    const m = { attributes: attrs(4, 4, 10, 2), xp: xpForLevel(4), skills: { visao: 77 } };
    let d = changeDraft(m, emptyAllocation(), 'skills', 'visao', 1);
    expect(d.skills.visao).toBe(1);
    d = changeDraft(m, d, 'skills', 'visao', 1);
    expect(d.skills.visao).toBe(1); // 22 do começo + 77 + 1: Visão para em 100
    expect(changeDraft(m, d, 'attributes', 'pontaria', 1)).toBe(d); // já está em 10
    expect(changeDraft(m, d, 'skills', 'rifles', -1)).toBe(d);
  });

  it('peso acima da carga pessoal tira 1 AP a cada 10% de excesso', () => {
    const heavy = { tronco: 'armadura-militar', pernas: 'calca-lona', maos: 'mosin-nagant' }; // 10,8 kg
    const ap = (vigor: number, maos = 'mosin-nagant') => statusOf({ attributes: attrs(vigor, 4, 4, 4), equipment: { ...heavy, maos } }, 'ap').max;
    expect(ap(1)).toBe(8); // limite 13
    expect(ap(0)).toBe(7); // limite 10: 8% acima
    expect(ap(8, 'm-134')).toBe(4); // 45,4 kg no limite 34: 34% acima
    expect(ap(1, 'm-134')).toBe(1); // muito acima: nunca menos de 1 AP
  });
});
