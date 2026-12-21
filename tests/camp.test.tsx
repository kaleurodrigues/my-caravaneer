import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { act } from 'react';
import { CAMP_ART, CAMP_STATIONS, campScale, campToScreen } from '../src/game/camp/layout';
import { gameEvents } from '../src/game/events';
import { WorldSession } from '../src/game/world/session';
import { createNewGameState } from '../src/save/saveManager';
import { CampHud } from '../src/ui/CampHud';

afterEach(cleanup);

const session = () => new WorldSession(createNewGameState(), () => {});

describe('acampamento', () => {
  it('tem um objeto para cada parte da gestão', () => {
    expect(CAMP_STATIONS.map((s) => s.id).sort()).toEqual(
      ['cargas', 'equipamento', 'gerenciamento', 'membros', 'oficina', 'transportes'],
    );
    for (const s of CAMP_STATIONS) expect(s.objects.length).toBeGreaterThan(0);
  });

  it('todas as artes existem, com sombra', () => {
    for (const art of CAMP_ART) {
      expect(existsSync(`public/sprites/acampamento/${art}.png`)).toBe(true);
      expect(existsSync(`public/sprites/acampamento/${art}-sombra.png`)).toBe(true);
    }
  });

  it('usa losangos de 64 x 32 e ampliação inteira', () => {
    expect(campToScreen(1, 0)).toEqual({ x: 32, y: 16 });
    expect(campToScreen(0, 1)).toEqual({ x: -32, y: 16 });
    expect(campScale(1280, 720)).toBe(2);
    expect(campScale(1920, 1080)).toBe(3);
    expect(campScale(300, 200)).toBe(1);
  });

  it('cada objeto abre o seu painel; Esc fecha e depois volta ao mapa', () => {
    const onLeave = vi.fn();
    render(<CampHud session={session()} onLeave={onLeave} />);
    for (const s of CAMP_STATIONS) {
      act(() => gameEvents.emit('camp-open', s.id));
      expect(screen.getByRole('dialog', { name: s.label })).toBeTruthy();
    }
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onLeave).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onLeave).toHaveBeenCalledOnce();
    fireEvent.keyDown(window, { key: 'a' });
    expect(onLeave).toHaveBeenCalledTimes(2);
  });

  it('mostra as cargas e os camelos da caravana', () => {
    render(<CampHud session={session()} onLeave={() => {}} />);
    act(() => gameEvents.emit('camp-open', 'cargas'));
    expect(screen.getByText('300 L')).toBeTruthy();
    act(() => gameEvents.emit('camp-open', 'transportes'));
    expect(screen.getByText('Camelos').nextSibling?.textContent).toBe('3');
  });
});
