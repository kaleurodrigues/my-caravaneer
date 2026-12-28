import { allowedAppearance, cycleOption, defaultAppearance, randomAppearance } from '../src/game/characters/appearance';
import { hexToRgb, hslToRgb, isSkin, mapLightness, recolor, rgbToHsl } from '../src/game/characters/recolor';
import {
  ATTR_MAX,
  ATTR_MIN,
  FREE_POINTS,
  NAME_MAX_LENGTH,
  changeAttribute,
  pointsLeft,
  randomAttributes,
  randomName,
  startingAttributes,
} from '../src/game/characters/attributes';

describe('recolor', () => {
  it('converte RGB e HSL ida e volta', () => {
    for (const hex of ['#f1c9a5', '#3b2619', '#55687a', '#808080']) {
      const rgb = hexToRgb(hex);
      const back = hslToRgb(rgbToHsl(...rgb));
      back.forEach((v, i) => expect(Math.abs(v - rgb[i])).toBeLessThanOrEqual(1));
    }
  });

  it('mantém preto e branco e leva o tom médio ao tom escolhido', () => {
    expect(mapLightness(0, 0.4, 0.7)).toBe(0);
    expect(mapLightness(1, 0.4, 0.7)).toBe(1);
    expect(mapLightness(0.4, 0.4, 0.7)).toBeCloseTo(0.7);
  });

  it('pinta só os pixels filtrados e preserva a ordem de claro e escuro', () => {
    // pele escura, pele clara, roupa de baixo branca, pixel transparente
    const data = new Uint8ClampedArray([120, 70, 40, 255, 200, 140, 100, 255, 240, 240, 240, 255, 0, 0, 0, 0]);
    recolor(data, '#55687a', isSkin);
    const hsl = (i: number) => rgbToHsl(data[i], data[i + 1], data[i + 2]);
    expect(hsl(0).h).toBeGreaterThan(180);
    expect(hsl(0).l).toBeLessThan(hsl(4).l);
    expect([...data.slice(8, 12)]).toEqual([240, 240, 240, 255]);
    expect([...data.slice(12)]).toEqual([0, 0, 0, 0]);
  });
});

describe('aparência', () => {
  it('percorre as opções incluindo "nenhuma"', () => {
    expect(cycleOption(['a', 'b'], null, 1)).toBe('a');
    expect(cycleOption(['a', 'b'], 'b', 1)).toBe(null);
    expect(cycleOption(['a', 'b'], null, -1)).toBe('b');
  });

  it('sorteia só o corpo que está no jogo, com as peças dele', () => {
    const catalogs = { masculino: { hair: ['curto'], beard: ['cheia'] }, feminino: { hair: ['rabo'], beard: [] } };
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 50; i++) {
      const a = randomAppearance(catalogs, rng);
      expect(a.hair === null || catalogs[a.body].hair.includes(a.hair)).toBe(true);
      expect(a.body).toBe('masculino');
    }
  });

  it('personagem feminina de um save passa para o corpo do jogo, com as mesmas cores', () => {
    const woman = { ...defaultAppearance('feminino', { hair: ['rabo'], beard: [] }), skin: '#123456', shirtColor: '#654321' };
    expect(allowedAppearance(woman)).toEqual({ ...woman, body: 'masculino', hair: 'curto' });
    expect(allowedAppearance({ ...woman, hair: null }).hair).toBeNull();
    const man = defaultAppearance('masculino', { hair: ['curto'], beard: [] });
    expect(allowedAppearance(man)).toBe(man);
  });
});

describe('atributos', () => {
  it('respeita pontos disponíveis, mínimo e máximo', () => {
    let a = startingAttributes();
    expect(pointsLeft(a)).toBe(FREE_POINTS);
    for (let i = 0; i < 10; i++) a = changeAttribute(a, 'vigor', 1);
    expect(a.vigor).toBe(4 + FREE_POINTS);
    expect(pointsLeft(a)).toBe(0);
    for (let i = 0; i < 10; i++) a = changeAttribute(a, 'astucia', -1);
    expect(a.astucia).toBe(ATTR_MIN);
    for (let i = 0; i < 10; i++) a = changeAttribute(a, 'vigor', 1);
    expect(a.vigor).toBe(ATTR_MAX);
  });

  it('atributos aleatórios gastam todos os pontos dentro dos limites', () => {
    for (let i = 0; i < 50; i++) {
      const a = randomAttributes();
      expect(pointsLeft(a)).toBe(0);
      Object.values(a).forEach((v) => expect(v).toBeGreaterThanOrEqual(ATTR_MIN));
      Object.values(a).forEach((v) => expect(v).toBeLessThanOrEqual(ATTR_MAX));
    }
  });

  it('nomes aleatórios cabem no campo', () => {
    for (let i = 0; i < 200; i++) {
      expect(randomName(i % 2 ? 'masculino' : 'feminino').length).toBeLessThanOrEqual(NAME_MAX_LENGTH);
    }
  });
});
