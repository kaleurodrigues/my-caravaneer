import { moralePerDay } from '../src/game/characters/morale';
import { statusOf } from '../src/game/characters/stats';
import { WorldSession } from '../src/game/world/session';
import { createNewGameState } from '../src/save/saveManager';

const ok = { fed: 1, watered: 1, taste: 0, resting: false };

describe('moral e comida', () => {
  it('descanso e sabor sobem, fome e sede descem', () => {
    expect(moralePerDay({}, ok)).toBe(0);
    expect(moralePerDay({}, { ...ok, resting: true })).toBe(3);
    expect(moralePerDay({}, { ...ok, taste: 9 })).toBeCloseTo(3);
    expect(moralePerDay({}, { ...ok, taste: -3 })).toBeCloseTo(-1);
    expect(moralePerDay({}, { ...ok, fed: 0, taste: 9, resting: true })).toBe(-8);
    expect(moralePerDay({}, { ...ok, watered: 0 })).toBe(-15);
    expect(moralePerDay({ drawback: 'pessimista' }, { ...ok, fed: 0, watered: 0 })).toBeCloseTo(-34.5);
  });

  const after24h = (foods: object, water: number) => {
    const s = new WorldSession(createNewGameState(), () => {});
    s.members[0].skills = {};
    s.members[0].attributes = { vigor: 0, reflexos: 0, pontaria: 0, astucia: 0 };
    s.state.foods = { ...foods };
    s.supplies.water = water;
    const planned = s.dailyUse.water;
    s.wait(24, 'Teste');
    for (let i = 0; i < 400 && s.activity.kind !== 'idle'; i++) s.tick(0.1);
    return { s, planned, moral: statusOf(s.members[0], 'moral').now };
  };

  it('a água da comida diminui a sede', () => {
    const { s, planned } = after24h({ 'carne-bovina': 10 }, 10);
    // 2.000 calorias são 1,149 kg de carne, com 40% de água.
    expect(planned).toBeCloseTo(2.35 - (2000 / 1740) * 0.4);
    expect(s.supplies.water).toBeCloseTo(10 - planned);
    // Leite tem mais água que a sede do dia: nada é bebido, e nada sobra.
    expect(after24h({ 'leite-camela': 10 }, 10).s.supplies.water).toBeCloseTo(10);
  });

  it('a moral muda com o que a caravana come e bebe, sem passar de 0 a 100', () => {
    expect(after24h({ 'carne-bovina': 10 }, 10).moral).toBeCloseTo(70 + 3 + 7 / 3);
    expect(after24h({}, 0).moral).toBeCloseTo(70 - 23);
    const { s } = after24h({}, 0);
    s.members[0].status = { moral: 5 };
    s.wait(24, 'Teste');
    for (let i = 0; i < 400 && s.activity.kind !== 'idle'; i++) s.tick(0.1);
    expect(statusOf(s.members[0], 'moral').now).toBe(0);
  });
});
