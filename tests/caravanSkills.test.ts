import { caravanSkill, gatheredPerDay } from '../src/game/characters/caravanSkills';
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
      s.state.camels = 1;
      Object.assign(s.supplies, { food: 30, water: 300, hay: 100 });
      return s;
    };
    const s = start();
    expect(gatheredPerDay(s.members)).toEqual({ food: 2, hay: 10 });
    s.wait(24, 'Teste');
    s.tick(12);
    const day = consumption(24, 1, s.camels);
    expect(s.supplies.food).toBeCloseTo(30 - day.food + 2);
    expect(s.supplies.hay).toBeCloseTo(100 - day.hay + 10);
    expect(s.supplies.water).toBeCloseTo(300 - day.water);

    const t = start();
    expect([[1, 0], [0, 1], [-1, 0], [0, -1]].some(([dx, dy]) => t.travelTo(t.tileX + dx * 4, t.tileY + dy * 4).ok)).toBe(true);
    t.tick(1);
    expect(t.supplies.food).toBeCloseTo(30 + (2 - PERSON_PER_DAY.food) / 24);

    // Sem animais, a coleta não junta feno.
    const alone = start();
    alone.state.camels = 0;
    expect(alone.gathered).toEqual({ food: 2, hay: 0 });
  });
});
