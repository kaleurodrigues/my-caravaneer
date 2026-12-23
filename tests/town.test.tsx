import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { act } from 'react';
import { campToScreen } from '../src/game/camp/layout';
import { gameEvents } from '../src/game/events';
import { FORTS, TOWN_ART, TOWN_PINS, TOWN_SIZE, townLayout } from '../src/game/town/layout';
import { WorldSession } from '../src/game/world/session';
import { FACTIONS, SETTLEMENT_TYPES } from '../src/game/world/worldMap';
import { createNewGameState } from '../src/save/saveManager';
import { TownHud } from '../src/ui/TownHud';

afterEach(cleanup);

const TYPES = SETTLEMENT_TYPES;
const VILLAGES = Object.keys(TOWN_SIZE) as (keyof typeof TOWN_SIZE)[];
const place = { x: 120, y: 340, faction: 'xerifes' as const };

describe('localidades', () => {
  it('todas as artes existem, e o cenário só usa artes carregadas', () => {
    for (const art of TOWN_ART) for (const s of ['', '-sombra']) expect(existsSync(`public/sprites/cidades/${art}${s}.png`), art + s).toBe(true);
    for (const id of TOWN_PINS) expect(existsSync(`public/sprites/cidades/pino-${id}.png`)).toBe(true);
    for (const faction of FACTIONS) {
      for (const type of TYPES) {
        const l = townLayout({ ...place, faction }, type);
        const arts = [...l.decor.map((o) => o.art), ...l.places.map((p) => p.object.art), ...(l.wall ? [`${l.wall}-fundo`, `${l.wall}-frente`] : [])];
        for (const art of arts) expect(TOWN_ART).toContain(art);
      }
    }
  });

  it('o número de casas segue o tipo, só cidades e fortes têm muralha, e todas têm mercado', () => {
    for (const type of VILLAGES) {
      const { decor, places } = townLayout(place, type);
      expect(decor.filter((o) => o.art.includes('-casa-')).length + places.length - 1).toBe(TOWN_SIZE[type].houses);
    }
    for (const type of TYPES) {
      const { places, wall } = townLayout(place, type);
      expect(!!wall).toBe(!type.startsWith('vilarejo'));
      expect(places.map((p) => p.id)).toEqual(type === 'cidade' ? ['mercado', 'clinica', 'escola'] : ['mercado']);
    }
  });

  it('é sempre igual para a mesma localidade e cabe inteira ao lado do menu', () => {
    for (const type of TYPES) {
      const l = townLayout(place, type);
      expect(townLayout(place, type)).toEqual(l);
      for (const o of [...l.decor.filter((d) => d.art.includes('-casa-')), ...l.places.map((p) => p.object)]) {
        const { x, y } = campToScreen(o.tx, o.ty);
        expect(x - 28).toBeGreaterThan(l.bounds.x);
        expect(Math.abs(y) + 30).toBeLessThan(l.bounds.height / 2);
      }
    }
  });

  it('o forte não tem casas: tem uma torre central e quartéis, tudo dentro da muralha', () => {
    for (const type of ['forte-pequeno', 'forte-medio'] as const) {
      const { decor, places } = townLayout(place, type);
      const inside = [...decor.filter((o) => /-(torre|quartel)-|poco|treino/.test(o.art)), places[0].object];
      expect(decor.some((o) => o.art.includes('-casa-'))).toBe(false);
      expect(inside.filter((o) => o.art.includes('-torre-'))).toHaveLength(1);
      expect(inside.filter((o) => o.art.includes('-quartel-')).length).toBe(type === 'forte-medio' ? 6 : 2);
      for (const o of inside) expect(Math.max(Math.abs(o.tx), Math.abs(o.ty))).toBeLessThan(FORTS[type].half - 0.6);
    }
  });

  it('o menu abre as telas, e os marcadores também', () => {
    const [onCamp, onLeave] = [vi.fn(), vi.fn()];
    render(<TownHud session={new WorldSession(createNewGameState(), () => {})} onCamp={onCamp} onLeave={onLeave} />);
    fireEvent.click(screen.getByText('Estatísticas'));
    expect(screen.getByRole('dialog').textContent).toContain('Nômades do Vento');
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByText('Mercado'));
    expect(screen.getByRole('dialog', { name: 'Mercado' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    act(() => gameEvents.emit('town-open', 'clinica'));
    expect(screen.getByRole('dialog', { name: 'Clínica' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByText('Caravana'));
    expect(onCamp).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByText('Partir'));
    expect(onLeave).toHaveBeenCalledOnce();
  });
});
