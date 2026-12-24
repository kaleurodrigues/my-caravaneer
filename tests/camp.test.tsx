import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { act } from 'react';
import { CAMP_ART, campLayout, campScale, campToScreen, isoZooms, screenToCamp } from '../src/game/camp/layout';
import { MAX_MEMBERS, MAX_TRANSPORTS, tentsFor } from '../src/game/camp/limits';
import { gameEvents } from '../src/game/events';
import { WorldSession } from '../src/game/world/session';
import { createNewGameState } from '../src/save/saveManager';
import { CampHud } from '../src/ui/CampHud';

afterEach(cleanup);

const CAMP_STATIONS = campLayout(1, { camelo: 3 }).stations;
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
    // Tela pequena começa enchendo a janela; na 4K a 150% começa mais longe, e dá para aproximar.
    expect(isoZooms(1280, 720, 1)).toEqual({ min: 1, max: 3, start: 2 });
    expect(isoZooms(3840, 2160, 1.5)).toEqual({ min: 2, max: 7, start: 4 });
    expect(isoZooms(300, 200, 2)).toEqual({ min: 1, max: 2, start: 1 });
  });

  it('carrega todas as artes que usa', () => {
    const { stations, decor } = campLayout(9, { camelo: 12 });
    for (const o of [...stations.flatMap((s) => s.objects), ...decor]) expect(CAMP_ART).toContain(o.art);
  });

  const objects = (l: ReturnType<typeof campLayout>, id: string) => l.stations.find((s) => s.id === id)!.objects;

  it('monta uma barraca para cada 5 membros, até 30 membros', () => {
    expect([1, 5, 6, 10, 11, 30].map(tentsFor)).toEqual([1, 1, 2, 2, 3, 6]);
    expect(tentsFor(99)).toBe(6);
    for (const n of [1, 5, 6, 30]) expect(objects(campLayout(n, { camelo: 3 }), 'membros')).toHaveLength(tentsFor(n));
  });

  it('mostra todos os transportes, até 10', () => {
    for (const n of [0, 1, 3, 4, 10]) expect(campLayout(1, { camelo: n }).transports).toHaveLength(n);
    expect(campLayout(1, { camelo: 50 }).transports).toHaveLength(MAX_TRANSPORTS);
    // Carroças, veículos e criação aparecem fora dos currais, cada um no seu lugar.
    const all = campLayout(1, { boi: 2, 'carroca-grande': 2, caminhao: 1, ovelha: 3 }).transports;
    expect(all.map((t) => t.id).sort()).toEqual(['boi', 'boi', 'caminhao', 'carroca-grande', 'carroca-grande', 'ovelha', 'ovelha', 'ovelha']);
    expect(new Set(all.map((t) => `${t.tx},${t.ty}`)).size).toBe(all.length);
  });

  it('crescer não muda o tamanho do mapa nem o que já estava montado', () => {
    const small = campLayout(1, { camelo: 3 });
    const big = campLayout(MAX_MEMBERS, { camelo: MAX_TRANSPORTS });
    expect(big.bounds).toEqual(small.bounds);
    expect(big.decor).toEqual(small.decor);
    expect(big.transports.slice(0, 3)).toEqual(small.transports);
    expect(objects(big, 'membros')[0]).toEqual(objects(small, 'membros')[0]);
  });

  it('separa barracas a oeste, área comum no centro e transportes a leste', () => {
    const l = campLayout(MAX_MEMBERS, { camelo: MAX_TRANSPORTS });
    const xs = (list: { tx: number; ty: number }[]) => list.map((o) => campToScreen(o.tx, o.ty).x);
    const common = ['gerenciamento', 'equipamento', 'oficina', 'cargas'].flatMap((id) => xs(objects(l, id)));
    expect(Math.max(...xs(objects(l, 'membros')))).toBeLessThan(Math.min(...common) - 150);
    expect(Math.min(...xs(l.transports))).toBeGreaterThan(Math.max(...common) + 150);
    expect(campToScreen(screenToCamp(70, 46).tx, screenToCamp(70, 46).ty)).toEqual({ x: 70, y: 46 });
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
    const s = session();
    render(<CampHud session={s} onLeave={() => {}} />);
    act(() => gameEvents.emit('camp-open', 'cargas'));
    expect(screen.getByText('12 L')).toBeTruthy();
    act(() => gameEvents.emit('camp-open', 'transportes'));
    expect(screen.queryByText('Camelos')).toBeNull(); // o jogo começa sem transporte
    s.state.transports = { camelo: 3 };
    act(() => s.say(''));
    act(() => gameEvents.emit('camp-open', 'membros'));
    act(() => gameEvents.emit('camp-open', 'transportes'));
    expect(screen.getByText('Camelos').nextSibling?.textContent).toBe('3');
  });
});
