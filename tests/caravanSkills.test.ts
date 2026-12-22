import { caravanSkill, gatheredPerDay } from '../src/game/characters/caravanSkills';
import { DAY_VISION_KM } from '../src/game/world/sky';
import { WorldSession } from '../src/game/world/session';
import { START_SUPPLIES, consumption } from '../src/game/world/supplies';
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
      return s;
    };
    const s = start();
    expect(gatheredPerDay(s.members)).toEqual({ food: 5, hay: 10 });
    s.wait(24, 'Teste');
    s.tick(12);
    const day = consumption(24, 1, s.camels);
    expect(s.supplies.food).toBeCloseTo(START_SUPPLIES.food - day.food + 5);
    expect(s.supplies.hay).toBeCloseTo(START_SUPPLIES.hay - day.hay + 10);
    expect(s.supplies.water).toBeCloseTo(START_SUPPLIES.water - day.water);

    const t = start();
    expect([[1, 0], [0, 1], [-1, 0], [0, -1]].some(([dx, dy]) => t.travelTo(t.tileX + dx * 4, t.tileY + dy * 4).ok)).toBe(true);
    t.tick(1);
    expect(t.supplies.food).toBeCloseTo(START_SUPPLIES.food + (5 - 1) / 24);
  });
});
