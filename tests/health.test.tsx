import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { liveThrough } from '../src/game/characters/health';
import { statusOf, type MemberStats } from '../src/game/characters/stats';
import { WorldSession } from '../src/game/world/session';
import { SaveManager, createNewGameState } from '../src/save/saveManager';
import { GameOver } from '../src/ui/GameOver';
import { memoryStorage } from './memoryStorage';

afterEach(cleanup);

const member = (): MemberStats => ({ attributes: { vigor: 4, reflexos: 4, pontaria: 4, astucia: 4 } });
const daysToDie = (m: MemberStats, day: Parameters<typeof liveThrough>[2]) => {
  for (let i = 1; i < 2000; i++) {
    const cause = liveThrough(m, 0.05, day);
    if (cause) return { cause, days: i * 0.05 };
  }
  return null;
};

describe('fome, sede e morte', () => {
  it('sem comida morre em uns 14 dias; sem água, em uns 4', () => {
    const hunger = daysToDie(member(), { fed: 0, watered: 1, resting: false })!;
    expect(hunger.cause).toBe('fome');
    expect(hunger.days).toBeCloseTo(14, 0);
    const thirst = daysToDie(member(), { fed: 1, watered: 0, resting: true })!;
    expect(thirst.cause).toBe('sede');
    expect(thirst.days).toBeCloseTo(3.75, 1);
    expect(daysToDie(member(), { fed: 1, watered: 1, resting: false })).toBeNull();
  });

  it('comendo e descansando, recupera peso e saúde', () => {
    const m: MemberStats = { ...member(), status: { peso: 80, saude: 40 } };
    liveThrough(m, 2, { fed: 1, watered: 1, resting: true });
    expect(statusOf(m, 'peso').now).toBe(86);
    expect(statusOf(m, 'saude').now).toBe(50);
  });

  it('o jogo para na morte, e a tela oferece os pontos de volta', () => {
    const saves = new SaveManager(memoryStorage());
    const { id, state } = saves.create(createNewGameState());
    const s = new WorldSession(state, (x) => saves.save(id, x), (x) => saves.addCheckpoint(id, x));
    s.save();
    s.stop();
    s.teleport(s.tileX, s.tileY);
    expect(saves.checkpoints(id)).toHaveLength(1);
    let restored = -1;
    render(<GameOver session={s} checkpoints={() => saves.checkpoints(id)} onRestore={(i) => (restored = i)} onExit={() => {}} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    s.state.foods = {};
    s.supplies.water = 0;
    act(() => {
      s.wait(Infinity, 'Teste');
      for (let i = 0; i < 2000 && !s.dead; i++) s.tick(0.25);
    });
    expect(screen.getByRole('dialog').textContent).toContain('morreu de sede no dia');
    const { day } = s.state;
    act(() => {
      s.wait(48, 'Teste');
      s.tick(20);
    });
    expect(s.state.day).toBe(day);
    // Recarregar a página não ressuscita; voltar ao ponto, sim.
    expect(new WorldSession(saves.load(id)!.state, () => {}).dead).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Voltar ao dia 1/ }));
    expect(restored).toBe(0);
    saves.restore(id, 0);
    const back = new WorldSession(saves.load(id)!.state, () => {});
    expect(back.dead).toBe(false);
    expect(back.supplies.water).toBe(12);
    saves.delete(id);
    expect(saves.checkpoints(id)).toEqual([]);
  });

  it('guarda só os 3 últimos pontos', () => {
    const saves = new SaveManager(memoryStorage());
    for (const day of [1, 2, 2, 3, 4]) saves.addCheckpoint('a', { ...createNewGameState(), day, location: 'x' });
    expect(saves.checkpoints('a').map((c) => c.day)).toEqual([4, 3, 2]);
    saves.save('a', createNewGameState());
    saves.restore('a', 1);
    expect(saves.load('a')!.state.day).toBe(3);
    expect(saves.checkpoints('a').map((c) => c.day)).toEqual([3, 2]);
  });
});
