import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { act } from 'react';
import { campToScreen } from '../src/game/camp/layout';
import { gameEvents } from '../src/game/events';
import { FORT_SIZE, TOWN_ART, TOWN_SIZE, townLayout } from '../src/game/town/layout';
import { FORT_PLANS, TOWN_PLANS } from '../src/game/town/plans';
import { PLACE_IDS, townPlaces } from '../src/game/world/shops';
import { WorldSession } from '../src/game/world/session';
import { FACTIONS, SETTLEMENT_TYPES, getWorldMap } from '../src/game/world/worldMap';
import { createNewGameState } from '../src/save/saveManager';
import { TownHud } from '../src/ui/TownHud';

afterEach(cleanup);

const TYPES = SETTLEMENT_TYPES;
const VILLAGES = Object.keys(TOWN_SIZE) as (keyof typeof TOWN_SIZE)[];
const place = { x: 120, y: 340, faction: 'xerifes' as const, name: 'Sem Nome' };
const all = getWorldMap().settlements;
const isFort = (type: string) => type.startsWith('forte');
/** Todas as localidades do mapa, também nos tipos que ainda podem virar. */
const cases = all.flatMap((s) => (isFort(s.type) ? [{ s, type: s.type }] : VILLAGES.map((type) => ({ s, type }))));

describe('localidades', () => {
  it('todas as artes existem, e o cenário só usa artes carregadas', () => {
    for (const art of TOWN_ART) for (const s of ['', '-sombra']) expect(existsSync(`public/sprites/cidades/${art}${s}.png`), art + s).toBe(true);
    for (const id of PLACE_IDS) expect(existsSync(`public/sprites/cidades/pino-${id}.png`)).toBe(true);
    for (const faction of FACTIONS) {
      for (const type of TYPES) {
        const l = townLayout({ ...place, faction }, type);
        for (const art of [...l.decor.map((o) => o.art), ...l.places.map((p) => p.object.art), ...(l.wall ?? [])]) expect(TOWN_ART).toContain(art);
      }
    }
  });

  it('cada localidade do mapa tem a própria planta, e nenhuma é igual a outra', () => {
    for (const s of all) expect(!!(isFort(s.type) ? FORT_PLANS : TOWN_PLANS)[s.name], s.name).toBe(true);
    const plans = Object.values(TOWN_PLANS).map((p) => JSON.stringify([p.streets, p.marks]));
    expect(new Set(plans).size).toBe(plans.length);
    const looks = all.map((s) => JSON.stringify(townLayout({ ...s, faction: 'xerifes', x: 1, y: 1 }, s.type).decor));
    expect(new Set(looks).size).toBe(looks.length);
  });

  it('o número de casas segue o tipo, só cidades e fortes têm muralha, e todas têm Mercado e Armazém', () => {
    for (const { s, type } of cases) {
      const { decor, places, wall } = townLayout(s, type);
      const homes = decor.filter((o) => o.art.includes('-casa-')).length + places.length - 1;
      if (isFort(type)) expect(decor.some((o) => o.art.includes('-casa-'))).toBe(false);
      else if (type === 'cidade') expect(homes, s.name).toBeGreaterThanOrEqual(28);
      else expect(homes, `${s.name} ${type}`).toBe(TOWN_SIZE[type as keyof typeof TOWN_SIZE]);
      expect(!!wall).toBe(!type.startsWith('vilarejo'));
      const ids = places.map((p) => p.id);
      expect(ids).toEqual(townPlaces(s, type));
      expect(ids.slice(0, 2)).toEqual(['mercado', 'armazem']);
      expect(new Set(ids).size).toBe(ids.length);
      // Os marcadores não ficam uns sobre os outros.
      const pins = places.map((p) => campToScreen(p.object.tx, p.object.ty));
      pins.forEach((p, i) => pins.slice(i + 1).forEach((q) => expect(Math.abs(p.x - q.x) >= 20 || Math.abs(p.y - q.y) >= 24, `${s.name} ${type}`).toBe(true)));
    }
  });

  it('todos os marcos da planta aparecem', () => {
    for (const { s, type } of cases) {
      const { marks } = (isFort(type) ? FORT_PLANS : TOWN_PLANS)[s.name];
      const shown = townLayout(s, type).decor.filter((o) => o.art === 'poco' || o.art.startsWith('marco-'));
      expect(shown.length, `${s.name} ${type}`).toBe(marks.length);
    }
  });

  it('é sempre igual para a mesma localidade e cabe inteira ao lado do menu', () => {
    for (const { s, type } of cases) {
      const l = townLayout(s, type);
      expect(townLayout(s, type)).toEqual(l);
      for (const o of [...l.decor.filter((d) => /-casa-|marco|poco/.test(d.art)), ...l.places.map((p) => p.object)]) {
        const { x, y } = campToScreen(o.tx, o.ty);
        expect(x - 24, s.name).toBeGreaterThan(l.bounds.x);
        expect(x, s.name).toBeLessThan(l.bounds.x + l.bounds.width - 156);
        expect(Math.abs(y) + 30, s.name).toBeLessThan(l.bounds.height / 2);
      }
    }
  });

  it('o forte tem uma torre central e quartéis, tudo dentro da muralha', () => {
    for (const s of all.filter((p) => isFort(p.type))) {
      const type = s.type as keyof typeof FORT_SIZE;
      const { decor, places } = townLayout(s, type);
      const inside = [...decor.filter((o) => /-(torre|quartel)-|poco|treino|marco/.test(o.art)), ...places.map((p) => p.object)];
      expect(inside.filter((o) => o.art.includes('-torre-'))).toHaveLength(1);
      expect(inside.filter((o) => o.art.includes('-quartel-')).length, s.name).toBe(FORT_SIZE[type].barracks);
      for (const o of inside) expect(Math.max(Math.abs(o.tx), Math.abs(o.ty))).toBeLessThan(FORT_SIZE[type].half - 0.4);
    }
  });

  it('o menu abre as telas, e os marcadores também', () => {
    const [onCamp, onLeave] = [vi.fn(), vi.fn()];
    render(<TownHud session={new WorldSession(createNewGameState(), () => {})} onCamp={onCamp} onLeave={onLeave} />);
    fireEvent.click(screen.getByText('Estatísticas'));
    expect(screen.getByRole('dialog').textContent).toContain('Nômades do Vento');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByText('Mercado')).toBeNull(); // as lojas abrem pelos marcadores
    act(() => gameEvents.emit('town-open', 'mercado'));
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
