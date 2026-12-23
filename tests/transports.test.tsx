import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { gameEvents } from '../src/game/events';
import { paceWith } from '../src/game/items/cargo';
import { caravanSpeed, cartGain, transportCount, transportUse, transportsLoad, walkSpeed } from '../src/game/items/transports';
import { WorldSession } from '../src/game/world/session';
import { getWorldMap, type Faction } from '../src/game/world/worldMap';
import { createNewGameState, type GameState } from '../src/save/saveManager';
import { TownHud } from '../src/ui/TownHud';

afterEach(cleanup);

/** Sessão parada numa localidade da facção, com dinheiro. */
function at(faction: Faction, money = 50000) {
  const s = new WorldSession(createNewGameState(), () => {});
  const place = getWorldMap().settlements.find((p) => p.faction === faction && p.type === 'vilarejo-grande')!;
  s.teleport(place.x, place.y);
  s.state.money = money;
  return s;
}
/** Tenta andar para uma casa perto, na primeira direção com caminho. */
function go(s: WorldSession, n = 4) {
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const result = s.travelTo(s.tileX + dx * n, s.tileY + dy * n);
    if (result.ok || result.reason === 'peso') return result;
  }
  throw new Error('sem caminho');
}

describe('transportes', () => {
  it('a carroça triplica o animal até o limite dela, atrelada da melhor forma', () => {
    expect(transportsLoad({ camelo: 2, burro: 1 })).toBe(430);
    expect(transportsLoad({ burro: 1, 'carroca-grande': 1 })).toBe(150);
    expect(transportsLoad({ camelo: 1, 'carroca-grande': 1 })).toBe(450);
    // A pequena rende mais no burro do que no boi, e nada no camelo.
    expect(cartGain({ camelo: 1, boi: 1, burro: 1, 'carroca-pequena': 1 })).toBe(100);
    expect(cartGain({ camelo: 1, 'carroca-pequena': 1 })).toBe(0);
    expect(cartGain({ camelo: 1, burro: 1, 'carroca-pequena': 1, 'carroca-grande': 1 })).toBe(260 + 100);
    expect(transportsLoad({ 'carro-leve': 1, burro: 1 }, false)).toBe(50);
    // A de fibra multiplica por 3,5; o vagão de metal só rende com animal forte; o caminhão leva 12 toneladas.
    expect(transportsLoad({ burro: 1, 'carroca-fibra': 1 })).toBe(175);
    expect(transportsLoad({ camelo: 1, 'carroca-fibra': 1 })).toBe(200);
    expect(transportsLoad({ camelo: 1, 'vagao-metal': 1 })).toBe(570);
    expect(transportsLoad({ caminhao: 1 })).toBe(12000);
    // Ovelha e cabra não carregam, não puxam carroça e não ocupam lugar de transporte, mas comem e bebem.
    expect(transportsLoad({ ovelha: 3, cabra: 2, 'carroca-pequena': 1 })).toBe(0);
    expect(transportCount({ ovelha: 3, cabra: 2, burro: 1 })).toBe(1);
    expect(transportUse({ ovelha: 2, cabra: 2 }, 'hay')).toBe(9);
    expect(transportUse({ ovelha: 2, cabra: 2 }, 'water')).toBe(17);
  });

  it('nômades vendem animais, até 10 transportes', () => {
    const s = at('nomades');
    expect(s.trade('carroca-pequena', 1)).toBe(false);
    s.state.transports = { boi: 8 };
    expect(s.trade('burro', 3)).toBe(false);
    expect(s.trade('burro', 2)).toBe(true);
    expect(s.trade('camelo', 1)).toBe(false);
    expect(s.trade('burro', -2)).toBe(true);
    expect(s.transports).toEqual({ boi: 8 });
  });

  it('sucateiros vendem carroças: cada uma precisa de um animal, que não sai enquanto a puxa', () => {
    const s = at('sucateiros');
    expect(s.trade('carroca-media', 1)).toBe(false);
    s.state.transports = { cavalo: 1 };
    expect(s.trade('carroca-media', 2)).toBe(false);
    expect(s.trade('carroca-media', 1)).toBe(true);
    expect(s.trade('cavalo', -1)).toBe(false);
    expect(s.trade('carroca-media', -1)).toBe(true);
    expect(s.trade('cavalo', -1)).toBe(true);
    expect(s.transports).toEqual({});
  });

  it('save antigo com camelos continua com eles', () => {
    const state: GameState = { ...createNewGameState(), camels: 3 };
    const s = new WorldSession(state, () => {});
    expect(s.transports).toEqual({ camelo: 3 });
    expect(state.camels).toBeUndefined();
  });

  it('o veículo gasta combustível pela distância, só andando', () => {
    const s = at('sucateiros');
    s.state.transports = { 'carro-leve': 1 };
    s.supplies.fuel = 10;
    s.wait(5, 'Teste');
    s.tick(10);
    expect(s.supplies.fuel).toBe(10);
    expect(go(s).ok).toBe(true);
    // Com lugar no carro, a caravana anda a 22 km/h.
    s.tick(0.5);
    expect(s.supplies.fuel).toBeCloseTo(10 - (11 * 7) / 100);
    const { limit } = s.cargo;
    const said: string[] = [];
    s.onMessage((m) => said.push(m));
    s.supplies.fuel = 0.01;
    s.tick(1);
    expect(s.supplies.fuel).toBe(0);
    expect(said.filter((m) => m.startsWith('O combustível acabou'))).toHaveLength(1);
    expect(limit - s.cargo.limit).toBeCloseTo(600);
  });

  it('a caravana anda na velocidade do mais lento, e quem tem montaria não vai a pé', () => {
    expect(walkSpeed(4)).toBe(5);
    expect(walkSpeed(20)).toBe(8);
    expect(caravanSpeed([4], {})).toBe(5);
    expect(caravanSpeed([0], { camelo: 1 })).toBe(6);
    expect(caravanSpeed([0, 4], { camelo: 1 })).toBe(5);
    expect(caravanSpeed([6], { burro: 1, cavalo: 1 })).toBe(5);
    expect(caravanSpeed([6], { cavalo: 2, 'carroca-grande': 2 })).toBe(12);
    expect(caravanSpeed([6], { camelo: 2, ovelha: 3 })).toBe(3.5);
    expect(caravanSpeed([2, 2, 2], { caminhao: 1 })).toBe(16);
    // Sem combustível o caminhão fica de fora, e todos vão a pé.
    expect(caravanSpeed([2, 2, 2], { caminhao: 1 }, false)).toBe(4);
    const s = at('sucateiros');
    const walking = s.kmh;
    s.state.transports = { cavalo: 1 };
    expect(s.kmh).toBe(12);
    expect(s.pace).toBeCloseTo(12 / 3.6);
    expect(walking).toBe(walkSpeed(s.members[0].attributes.reflexos));
  });

  it('peso demais deixa a caravana lenta, e acima de 50% ela não anda', () => {
    expect(paceWith(100, 100)).toBe(1);
    expect(paceWith(110, 100)).toBeCloseTo(0.9);
    expect(paceWith(150, 100)).toBeCloseTo(0.5);
    expect(paceWith(151, 100)).toBe(0);
    expect(paceWith(1, 0)).toBe(0);
    const s = at('nomades');
    const { weight, limit } = s.cargo;
    expect(go(s).ok).toBe(true);
    const normal = s.remainingHours;
    s.stop();
    s.state.goods = { sal: limit * 1.25 - weight };
    expect(go(s).ok).toBe(true);
    expect(s.remainingHours).toBeCloseTo(normal / 0.75);
    s.goods.sal = limit * 2;
    s.tick(1);
    expect(s.activity.kind).toBe('idle');
    expect(go(s)).toEqual({ ok: false, reason: 'peso' });
  });

  it('compra um transporte na tela do mercado', () => {
    const s = at('nomades', 5000);
    render(<TownHud session={s} onCamp={() => {}} onLeave={() => {}} />);
    act(() => gameEvents.emit('town-open', s.market!.places.includes('transportes') ? 'transportes' : 'armazem'));
    fireEvent.mouseEnter(screen.getByText('Burro').closest('button')!);
    expect(screen.getByRole('tooltip').textContent).toContain('Carrega50 kgFeno por dia3 kg');
    fireEvent.click(screen.getByText('Burro', { selector: '.market-theirs span' }));
    fireEvent.click(screen.getByText('Confirmar'));
    fireEvent.click(screen.getByRole('button', { name: 'Negociar' }));
    expect(s.transports).toEqual({ burro: 1 });
    expect(screen.getByRole('dialog').textContent).toContain('Transportes1 de 10');
  });
});
