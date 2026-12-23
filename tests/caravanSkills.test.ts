import { caravanSkill, gatheredPerDay } from '../src/game/characters/caravanSkills';
import { FOODS, HUNTED_KCAL, eat, foodKcal } from '../src/game/items/foods';
import { DAY_VISION_KM } from '../src/game/world/sky';
import { WorldSession } from '../src/game/world/session';
import { PERSON_PER_DAY, consumption } from '../src/game/world/supplies';
import { createNewGameState } from '../src/save/saveManager';

/** Membro com `level` em todas as perícias da caravana usadas aqui. */
const member = (level: number) => {
  const attributes = { vigor: 0, reflexos: 0, pontaria: 0, astucia: 0 };
  return { attributes, skills: { medicina: level, visao: level, caca: level, coleta: level } };
};

describe('perícias da caravana', () => {
  it('o melhor conta inteiro, o segundo metade, o terceiro um terço', () => {
    expect(caravanSkill([60, 100, 40, 90].map(member), 'medicina')).toBeCloseTo(175);
    expect(caravanSkill([], 'medicina')).toBe(0);
  });

  it('na visão vale só o melhor', () => {
    expect(caravanSkill([60, 100, 40].map(member), 'visao')).toBe(100);
  });

  it('visão 100 aumenta o raio em 20%, de dia e nos sinais', () => {
    const s = new WorldSession(createNewGameState(), () => {});
    s.world.hour = 12;
    Object.assign(s.members[0], member(0));
    expect(s.sky.visionKm).toBeCloseTo(DAY_VISION_KM);
    Object.assign(s.members[0], member(100));
    expect(s.sky.visionKm).toBeCloseTo(DAY_VISION_KM * 1.2);
    expect(s.visionRadius).toBeCloseTo(s.sky.vision);
  });

  it('caça traz comida e coleta traz feno, parada ou viajando', () => {
    const start = () => {
      const s = new WorldSession(createNewGameState(), () => {});
      Object.assign(s.members[0], member(100));
      s.state.transports = { camelo: 1, 'carroca-grande': 1 };
      Object.assign(s.supplies, { water: 300, hay: 100 });
      s.state.foods = { 'carne-bovina': 30 };
      return s;
    };
    const s = start();
    expect(gatheredPerDay(s.members)).toEqual({ food: 2, hay: 10 });
    const day = consumption(24, 1, s.transports);
    s.wait(24, 'Teste');
    s.tick(12);
    expect(s.supplies.food).toBeCloseTo(30 * 1740 - day.food + 2 * HUNTED_KCAL);
    expect(s.supplies.hay).toBeCloseTo(100 - day.hay + 10);
    // A comida traz parte da água.
    expect(s.supplies.water).toBeGreaterThan(300 - day.water);

    const t = start();
    expect([[1, 0], [0, 1], [-1, 0], [0, -1]].some(([dx, dy]) => t.travelTo(t.tileX + dx * 4, t.tileY + dy * 4).ok)).toBe(true);
    t.tick(1);
    expect(t.supplies.food).toBeCloseTo(30 * 1740 + (2 * HUNTED_KCAL - PERSON_PER_DAY.food) / 24);
    expect(t.foods['carne-cobra']).toBeGreaterThan(0);

    // Sem animais, a coleta não junta feno.
    const alone = start();
    alone.state.transports = {};
    expect(alone.gathered).toEqual({ food: 2, hay: 0 });
  });

  it('come a mesma parte de cada alimento, contando as calorias', () => {
    expect(Object.keys(FOODS)).toHaveLength(28);
    const stock = { 'queijo-cabra': 2, 'carne-cabra': 1 };
    eat(stock, foodKcal(stock) / 2);
    expect(stock['queijo-cabra']).toBeCloseTo(1);
    expect(stock['carne-cabra']).toBeCloseTo(0.5);
    eat(stock, 99999);
    expect(stock).toEqual({});
  });

  it('avisa uma vez só que a comida acabou', () => {
    const s = new WorldSession(createNewGameState(), () => {});
    Object.assign(s.members[0], member(5));
    const said: string[] = [];
    s.onMessage((m) => said.push(m));
    s.supplies.water = 999;
    s.wait(24 * 12, 'Teste');
    for (let i = 0; i < 400; i++) s.tick(0.5);
    expect(said.filter((t) => t === 'A comida acabou!')).toHaveLength(1);
  });

  it('save antigo, com a comida em kg, vira carne de cabra', () => {
    const state = createNewGameState();
    state.supplies = { food: 4, water: 1, hay: 0, medicine: 0, fuel: 0, electricity: 0 };
    const s = new WorldSession(state, () => {});
    expect(s.foods).toEqual({ 'carne-cabra': 4 });
    expect(JSON.parse(JSON.stringify(state)).supplies.food).toBe(7800);
  });
});
