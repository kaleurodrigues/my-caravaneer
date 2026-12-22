import { describe, expect, it } from 'vitest';
import { createNewGameState } from '../src/save/saveManager';
import { HUNTED_KCAL, START_FOODS, foodKcal } from '../src/game/items/foods';
import { WorldSession } from '../src/game/world/session';
import { CAMEL_PER_DAY, PERSON_PER_DAY, START_SUPPLIES, consumption } from '../src/game/world/supplies';
import { BASE_KMH } from '../src/game/world/terrain';

const newSession = () => new WorldSession(createNewGameState(), () => {});

describe('suprimentos', () => {
  it('calcula o consumo por dia de pessoas e camelos', () => {
    const c = consumption(48, 1, 3);
    expect(c.food).toBeCloseTo(2 * PERSON_PER_DAY.food);
    expect(c.hay).toBeCloseTo(2 * 3 * CAMEL_PER_DAY.hay);
    expect(c.water).toBeCloseTo(2 * (PERSON_PER_DAY.water + 3 * CAMEL_PER_DAY.water));
    expect(c.fuel).toBe(0);
  });

  it('completa saves antigos sem os recursos novos', () => {
    const state = createNewGameState();
    state.supplies = { food: 5, water: 7 } as never;
    const s = new WorldSession(state, () => {});
    expect(s.foods).toEqual({ 'carne-cabra': 5 });
    expect(s.supplies.hay).toBe(START_SUPPLIES.hay);
    expect(s.supplies.fuel).toBe(0);
  });

  it('cada jogo novo tem os seus próprios suprimentos', () => {
    const a = newSession();
    const b = newSession();
    a.foods['queijo-cabra'] = 0.5;
    expect(b.foods).toEqual(START_FOODS);
  });

  it('gasta comida e água com o tempo e avisa quando acaba', () => {
    const s = newSession();
    const said: string[] = [];
    s.onMessage((t) => said.push(t));
    s.wait(24, 'Acampando');
    for (let i = 0; i < 100 && s.activity.kind !== 'idle'; i++) s.tick(1);
    const day = consumption(24, s.crew, s.camels);
    const found = s.gathered;
    expect(s.supplies.food).toBeCloseTo(foodKcal(START_FOODS) - day.food + found.food * HUNTED_KCAL);
    expect(s.supplies.hay).toBeCloseTo(START_SUPPLIES.hay - day.hay + found.hay);
    // A comida traz parte da água.
    expect(s.supplies.water).toBeGreaterThan(START_SUPPLIES.water - day.water);
    expect(s.supplies.water).toBeLessThan(START_SUPPLIES.water);

    s.supplies.water = 0.4;
    s.wait(5, 'Esperando');
    for (let i = 0; i < 100 && s.activity.kind !== 'idle'; i++) s.tick(1);
    expect(s.supplies.water).toBe(0);
    expect(said.filter((t) => t === 'A água acabou!')).toHaveLength(1);
    // Com a caça trazendo menos do que se come, o aviso também aparece uma vez só.
    s.state.foods = { 'carne-cabra': 0.01 };
    s.wait(24, 'Esperando');
    for (let i = 0; i < 100 && s.activity.kind !== 'idle'; i++) s.tick(0.1);
    expect(said.filter((t) => t === 'A comida acabou!')).toHaveLength(1);
  });
});

describe('planejador de viagem', () => {
  it('soma trechos, distância, tempo e suprimentos', () => {
    const s = newSession();
    const [x, y] = [s.tileX, s.tileY];
    expect(s.addStop(x + 3, y).ok).toBe(true);
    expect(s.addStop(x + 3, y + 4).ok).toBe(true);
    const p = s.planSummary;
    expect(p.legs).toHaveLength(2);
    expect(p.hours).toBeCloseTo(p.legs[0].hours + p.legs[1].hours);
    expect(p.km).toBeCloseTo(p.hours * BASE_KMH);
    expect(p.need.water).toBeCloseTo((s.dailyUse.water * p.hours) / 24);
    expect(p.have).toBe(s.supplies);
  });

  it('desfaz e limpa paradas', () => {
    const s = newSession();
    s.addStop(s.tileX + 2, s.tileY);
    s.addStop(s.tileX + 2, s.tileY + 2);
    s.undoStop();
    expect(s.stops).toHaveLength(1);
    s.clearPlan();
    expect(s.planSummary.legs).toHaveLength(0);
  });

  it('parte seguindo todas as paradas e chega na última', () => {
    const s = newSession();
    const [x, y] = [s.tileX, s.tileY];
    s.setPlanning(true);
    s.addStop(x + 2, y);
    s.addStop(x + 2, y + 2);
    expect(s.startPlan().ok).toBe(true);
    expect(s.planning).toBe(false);
    for (let i = 0; i < 1000 && s.activity.kind !== 'idle'; i++) s.tick(1);
    expect([s.tileX, s.tileY]).toEqual([x + 2, y + 2]);
  });

  it('não marca parada no mesmo lugar da anterior', () => {
    const s = newSession();
    expect(s.addStop(s.tileX, s.tileY)).toEqual({ ok: false, reason: 'aqui' });
  });
});

describe('esperar', () => {
  it('corre o tempo com a caravana parada até mandar parar', () => {
    const s = newSession();
    const [x, y] = [s.tileX, s.tileY];
    s.toggleWait();
    expect(s.waiting).toBe(true);
    for (let i = 0; i < 20; i++) s.tick(1);
    expect(s.waiting).toBe(true);
    expect(s.state.day).toBeGreaterThan(1);
    expect([s.tileX, s.tileY]).toEqual([x, y]);
    s.toggleWait();
    expect(s.activity.kind).toBe('idle');
  });
});
