import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { act } from 'react';
import { MAX_MEMBERS } from '../src/game/camp/limits';
import { pointsLeft } from '../src/game/characters/attributes';
import { levelOf, pointsAvailable } from '../src/game/characters/progress';
import { SKILLS, SKILL_MAX, skillOf, statusOf } from '../src/game/characters/stats';
import { gameEvents } from '../src/game/events';
import { START_EQUIPMENT } from '../src/game/items/items';
import { APPLICANTS, FACTION_SKILLS, newApplicant, refreshApplicants, salaryOf } from '../src/game/world/hiring';
import { WorldSession } from '../src/game/world/session';
import { FACTIONS, SETTLEMENT_TYPES } from '../src/game/world/worldMap';
import { SaveManager, createNewGameState } from '../src/save/saveManager';
import { TownHud } from '../src/ui/TownHud';
import { memoryStorage } from './memoryStorage';

afterEach(cleanup);

const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
/** O jogo começa parado em Poço Velho, um vilarejo grande. */
const start = (money = 500) => {
  const s = new WorldSession({ ...createNewGameState(), money }, () => {});
  return s;
};
const run = (s: WorldSession, hours: number) => {
  s.wait(hours, 'Teste');
  for (let i = 0; i < 4000 && s.activity.kind !== 'idle'; i++) s.tick(0.1);
};

describe('candidatos', () => {
  it('cada tipo de localidade tem a sua quantidade e os seus níveis', () => {
    const rng = seeded();
    for (const type of SETTLEMENT_TYPES)
      for (const faction of FACTIONS) {
        const { count, levels } = APPLICANTS[type];
        const { list } = refreshApplicants(undefined, 1, faction, type, [], rng);
        expect(list).toHaveLength(count);
        expect(new Set(list.map((a) => a.name)).size).toBe(count);
        for (const a of list) {
          expect(levelOf(a)).toBeGreaterThanOrEqual(levels[0]);
          expect(levelOf(a)).toBeLessThanOrEqual(levels[1]);
        }
      }
  });

  it('vêm com os pontos de nível gastos, dentro das regras, e só com a roupa do corpo', () => {
    const rng = seeded(7);
    for (let i = 0; i < 200; i++) {
      const a = newApplicant('xerifes', [1, 8], [], rng);
      expect(pointsAvailable(a).skill).toBe(0);
      expect(pointsLeft(a.attributes) + (a.spent?.attribute ?? 0)).toBe(0);
      for (const s of SKILLS) expect(skillOf(a, s.id)).toBeLessThanOrEqual(SKILL_MAX);
      expect(a.equipment).toEqual(START_EQUIPMENT);
      expect(a.appearance.body).toBe('masculino');
    }
  });

  it('são melhores no que a facção faz', () => {
    const rng = seeded(3);
    const best = Array.from({ length: 200 }, () => {
      const a = newApplicant('sucateiros', [5, 5], [], rng);
      return [...SKILLS].sort((x, y) => skillOf(a, y.id) - skillOf(a, x.id))[0].id;
    });
    expect(best.filter((id) => FACTION_SKILLS.sucateiros.includes(id)).length).toBeGreaterThan(140);
  });

  it('o salário é 40, mais 20 por nível e metade da melhor perícia, de 5 em 5', () => {
    const base = { name: 'X', appearance: {} as never, attributes: { vigor: 4, reflexos: 4, pontaria: 8, astucia: 4 } };
    expect(salaryOf(base)).toBe(50); // melhor perícia 20
    expect(salaryOf({ ...base, xp: 1000, skills: { rifles: 40 } })).toBe(150); // nível 5, Rifles 60
  });

  it('a lista só muda depois de uma semana, e aí uma parte dela', () => {
    const rng = seeded(5);
    const first = refreshApplicants(undefined, 1, 'legiao', 'cidade', [], rng);
    expect(refreshApplicants(first, 7, 'legiao', 'cidade', [], rng)).toBe(first);
    const later = refreshApplicants(first, 9, 'legiao', 'cidade', [], rng);
    expect(later.at).toBe(8);
    expect(later.list).toHaveLength(5);
    const kept = later.list.filter((a) => first.list.includes(a)).length;
    expect(kept).toBeGreaterThan(0);
    expect(kept).toBeLessThan(5);
  });
});

describe('contratar', () => {
  it('paga a primeira semana, e a pessoa passa a contar em toda a caravana', () => {
    const s = start();
    const [a] = s.applicants;
    expect(s.applicants).toHaveLength(3);
    const before = { limit: s.cargo.limit, food: s.dailyUse.food, water: s.dailyUse.water };
    expect(s.hire(a)).toBe(true);
    expect(s.state.money).toBe(500 - a.salary);
    expect([s.crew, s.weeklyWages, s.applicants.length]).toEqual([2, a.salary, 2]);
    expect(s.members[1]).toMatchObject({ name: a.name, paidUntil: s.state.day + 7 });
    expect(s.cargo.limit).toBeGreaterThan(before.limit);
    expect(s.dailyUse.food).toBeCloseTo(2 * before.food);
    expect(s.dailyUse.water).toBeGreaterThan(before.water);
    expect(s.hire(a)).toBe(false); // já não está mais procurando trabalho
  });

  it('recusa sem dinheiro ou com a caravana cheia', () => {
    const poor = start(10);
    expect(poor.hireBlock(poor.applicants[0])).toContain('dinheiro');
    expect(poor.hire(poor.applicants[0])).toBe(false);
    expect(poor.state.money).toBe(10);
    const full = start(90000);
    full.state.hired = Array.from({ length: MAX_MEMBERS - 1 }, (_, i) => ({ ...newApplicant('nomades', [1, 1]), name: `P${i}`, paidUntil: 8 }));
    expect(full.crew).toBe(30);
    expect(full.hireBlock(full.applicants[0])).toContain('30');
    expect(full.hire(full.applicants[0])).toBe(false);
  });

  it('o contratado se equipa pela carga e continua lá depois de salvar e carregar', () => {
    const saves = new SaveManager(memoryStorage());
    const file = saves.create(createNewGameState());
    const s = new WorldSession(saves.load(file.id)!.state, (state) => saves.save(file.id, state));
    const name = s.applicants[0].name;
    const others = s.applicants.slice(1).map((a) => a.name);
    s.hire(s.applicants[0]);
    s.items['machadinha'] = 1;
    expect(s.equip(1, 'machadinha')).toBe(true);
    const again = new WorldSession(saves.load(file.id)!.state, () => {});
    expect(again.members[1]).toMatchObject({ name, equipment: { maos: 'machadinha' } });
    expect(again.applicants.map((a) => a.name)).toEqual(others);
  });
});

describe('morte de um contratado', () => {
  it('não acaba o jogo: os itens voltam para a carga e a moral dos outros cai', () => {
    const s = start();
    s.hire(s.applicants[0]);
    const m = s.members[1];
    s.items['machadinha'] = 1;
    s.equip(1, 'machadinha');
    m.status = { saude: 0.01 };
    s.supplies.water = 0;
    s.state.foods = {};
    const said: string[] = [];
    s.onMessage((t) => said.push(t));
    run(s, 1);
    expect(s.members).toHaveLength(1);
    expect(s.dead).toBe(false);
    expect(s.items['machadinha']).toBe(1);
    expect(s.items['camisa-lona']).toBe(1);
    expect(said.some((t) => t.startsWith(`${m.name} morreu de sede`))).toBe(true);
    expect(statusOf(s.members[0], 'moral').now).toBeLessThan(60.1);
  });
});

describe('tela de contratação', () => {
  it('mostra os candidatos e contrata pelo botão', () => {
    const s = start();
    render(<TownHud session={s} onCamp={() => {}} onLeave={() => {}} />);
    act(() => gameEvents.emit('town-open', 'mercado'));
    fireEvent.click(screen.getByTitle('Contratar pessoal'));
    const panel = screen.getByRole('dialog', { name: 'Contratar pessoal' });
    const cards = within(panel).getAllByRole('listitem');
    expect(cards).toHaveLength(3);
    expect(panel.textContent).toContain('1 de 30');
    s.applicants.forEach((a, i) => expect(cards[i].textContent).toContain(`$ ${a.salary} por semana`));
    const cheap = [...s.applicants].sort((a, b) => a.salary - b.salary)[0];
    fireEvent.click(within(panel).getByRole('button', { name: `Contratar ${cheap.name}` }));
    expect(panel.textContent).toContain('2 de 30');
    expect(within(panel).getAllByRole('listitem')).toHaveLength(2);
  });
});
