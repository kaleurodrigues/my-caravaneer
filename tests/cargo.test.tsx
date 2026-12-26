import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { gameEvents } from '../src/game/events';
import { cargoLimit, cargoWeight, membersLoad, supplyUnits } from '../src/game/items/cargo';
import { itemById } from '../src/game/items/items';
import { START_FOODS } from '../src/game/items/foods';
import { WorldSession } from '../src/game/world/session';
import { START_SUPPLIES } from '../src/game/world/supplies';
import { createNewGameState, type GameState } from '../src/save/saveManager';
import { CampHud } from '../src/ui/CampHud';

afterEach(cleanup);

describe('carga da caravana', () => {
  it('soma o peso dos suprimentos e dos itens', () => {
    expect(cargoWeight(START_SUPPLIES, START_FOODS, {})).toBe(15);
    expect(cargoWeight(START_SUPPLIES, START_FOODS, { 'camisa-lona': 2, 'mosin-nagant': 1 })).toBeCloseTo(15 + 1.2 + itemById('mosin-nagant')!.weight);
  });

  it('o limite soma os transportes e a sobra da carga pessoal', () => {
    const s = new WorldSession(createNewGameState(), () => {});
    expect(membersLoad(s.members)).toBeCloseTo(20.6); // 22 menos a roupa
    expect(cargoLimit(s.members, { camelo: 3 })).toBeCloseTo(590.6);
    // Jogo novo: sem transporte, e tudo cabe no que a pessoa carrega.
    expect(s.crew).toBe(1);
    expect(s.transports).toEqual({});
    expect(s.cargo.limit).toBeCloseTo(20.6);
    expect(s.cargo.weight).toBeLessThanOrEqual(s.cargo.limit);
    // Vestir tira da carga e da sobra pessoal ao mesmo tempo.
    s.unequip(0, 'tronco');
    const before = s.cargo;
    expect(s.equip(0, 'camisa-lona')).toBe(true);
    expect(before.weight - s.cargo.weight).toBeCloseTo(0.6);
    expect(before.limit - s.cargo.limit).toBeCloseTo(0.6);
    // Quem já está com peso demais não ajuda, mas também não atrapalha.
    expect(membersLoad([{ ...s.members[0], equipment: { ...s.members[0].equipment, maos: 'mosin-nagant' }, attributes: { ...s.members[0].attributes, vigor: 1 }, drawback: 'costas-ruins' }])).toBe(0);
  });

  it('os alimentos pesam o que são, e o fardo aberto ainda pesa inteiro', () => {
    const s = new WorldSession(createNewGameState(), () => {});
    s.state.foods = { 'ovo-cobra': 0.22, 'carne-cabra': 2.3 };
    s.supplies.hay = 12;
    expect(supplyUnits('hay', 12)).toBe(2);
    expect(s.cargo.weight).toBeCloseTo(12 + 20 + 2.52);
    s.discardFood('ovo-cobra', 4);
    expect(s.foods['ovo-cobra']).toBeCloseTo(0.132);
    expect(s.discardFood('carne-cabra', 3)).toBe(true);
    expect(s.discardFood('carne-cabra', 1)).toBe(false);
    expect(s.foods['carne-cabra']).toBeUndefined();
  });

  it('descartar nunca passa do que existe', () => {
    const s = new WorldSession(createNewGameState(), () => {});
    expect(s.discardSupply('water', 999)).toBe(true);
    expect(s.supplies.water).toBe(0);
    expect(s.discardSupply('water', 1)).toBe(false);
    expect(s.discardSupply('water', -5)).toBe(false);
    s.items['mosin-nagant'] = 1;
    expect(s.discardItem('mosin-nagant', 3)).toBe(true);
    expect(s.discardItem('mosin-nagant', 1)).toBe(false);
    expect(s.items).toEqual({});
  });

  it('a tela filtra, mostra detalhes e só descarta depois de confirmar', () => {
    let saved: GameState | null = null;
    const s = new WorldSession(createNewGameState(), (x) => (saved = JSON.parse(JSON.stringify(x))));
    s.items['mosin-nagant'] = 1;
    render(<CampHud session={s} onLeave={() => {}} />);
    act(() => gameEvents.emit('camp-open', 'cargas'));
    expect(screen.getByRole('dialog').textContent).toContain('19 kg de 20,6 kg');
    fireEvent.click(screen.getByRole('button', { name: 'Equipamentos' }));
    expect(screen.queryByRole('button', { name: 'Água: 12 L' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tudo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Água: 12 L' }));
    expect(screen.getByRole('region', { name: 'Detalhes' }).textContent).not.toContain('Dura');
    fireEvent.click(screen.getByRole('button', { name: 'Queijo de cabra: 2' }));
    expect(screen.getByRole('region', { name: 'Detalhes' }).textContent).toContain('Calorias em 100 g364Porcentagem de água45%Sabor+9');
    fireEvent.click(screen.getByRole('button', { name: 'Água: 12 L' }));
    fireEvent.change(screen.getByRole('slider'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Descartar 5 L' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(s.supplies.water).toBe(12);
    fireEvent.click(screen.getByRole('button', { name: 'Descartar 5 L' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(saved!.supplies!.water).toBe(7);
    fireEvent.click(screen.getByRole('button', { name: 'Mosin-Nagant: 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(screen.queryByRole('button', { name: 'Mosin-Nagant: 1' })).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
