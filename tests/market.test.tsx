import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { GOOD_IDS } from '../src/game/items/goods';
import { PRODUCTS, productById } from '../src/game/items/products';
import { FACTION_TRADE, FORBIDDEN, Market, recover } from '../src/game/world/market';
import { shopFor, townPlaces } from '../src/game/world/shops';
import { WorldSession } from '../src/game/world/session';
import { createNewGameState, type GameState } from '../src/save/saveManager';
import { gameEvents } from '../src/game/events';
import { TownHud } from '../src/ui/TownHud';

afterEach(cleanup);

type F = keyof typeof FACTION_TRADE;
const market = (faction: F, cunning = 4) => new Market({ id: 'teste', faction, x: 5, y: 5 }, 'vilarejo-grande', { at: 1, delta: {} }, cunning);
const offer = (m: Market, id: string) => m.offer(productById(id)!)!;

describe('mercado', () => {
  it('todo produto tem preço, e as listas das facções só citam produtos que existem', () => {
    expect(GOOD_IDS).toHaveLength(29);
    for (const p of PRODUCTS) expect(p.price, p.id).toBeGreaterThan(0);
    const listed = Object.values(FACTION_TRADE).flatMap((t) => [...t.makes, ...t.needs]);
    for (const id of [...listed, ...Object.values(FORBIDDEN).flat()]) expect(productById(id), id).toBeTruthy();
  });

  it('quem produz vende barato e quem precisa paga mais: há lucro na rota', () => {
    const [from, to] = [market('nomades'), market('xerifes')];
    expect(to.sellTotal(offer(to, 'pele'), 5)).toBeGreaterThan(1.3 * from.buyTotal(offer(from, 'pele'), 5));
    expect(to.offer(productById('alcool')!)).toBeNull();
    expect(productById('carne-humana')).toBeUndefined();
  });

  it('cada produto fica numa loja só, e o Armazém cobre a loja que falta', () => {
    const p = (id: string) => productById(id)!;
    const small = townPlaces({ faction: 'nomades', x: 1, y: 1 }, 'vilarejo-pequeno');
    expect(small.slice(0, 2)).toEqual(['mercado', 'armazem']);
    expect(['la', 'feijao', 'hay', 'medicine', 'armadura-sucata', 'rifle-sucata', 'camelo'].map((id) => shopFor(p(id), ['mercado', 'armazem']))).toEqual(
      ['mercado', 'mercado', 'mercado', 'armazem', 'armazem', 'armazem', 'armazem'],
    );
    expect(shopFor(p('rifle-sucata'), ['mercado', 'armazem', 'armas'])).toBe('armas');
    expect(shopFor(p('camelo'), ['mercado', 'armazem', 'transportes'])).toBe('transportes');
    for (const faction of Object.keys(FACTION_TRADE) as F[]) {
      const m = market(faction);
      const shops = (['mercado', 'armazem', 'armas', 'transportes'] as const).filter((id) => m.places.includes(id));
      const sold = shops.flatMap((shop) => {
        const list = m.offers(shop, () => 1);
        expect(m.offers(shop, () => 0).length, `${faction} ${shop}`).toBeGreaterThan(0);
        return list.map((o) => o.product.id);
      });
      expect(new Set(sold).size).toBe(sold.length);
      expect(sold.length).toBe(PRODUCTS.length - (FORBIDDEN[faction]?.length ?? 0));
    }
  });

  it('comprar e vender no mesmo lugar nunca dá lucro', () => {
    for (const cunning of [0, 4, 20]) {
      for (const faction of Object.keys(FACTION_TRADE) as F[]) {
        for (const p of PRODUCTS) {
          const m = market(faction, cunning);
          const o = m.offer(p);
          if (!o || o.stock < 1) continue;
          const n = Math.min(5, o.stock);
          const paid = m.buyTotal(o, n);
          m.move(p.id, -n);
          expect(m.sellTotal(offer(m, p.id), n), `${faction} ${p.id}`).toBeLessThan(paid);
        }
      }
    }
  });

  it('Astúcia melhora os preços, e o estoque volta ao normal com os dias', () => {
    const [dull, sharp] = [market('nomades', 0), market('nomades', 10)];
    expect(sharp.buyTotal(offer(sharp, 'la'), 3)).toBeLessThan(dull.buyTotal(offer(dull, 'la'), 3));
    expect(sharp.sellTotal(offer(sharp, 'la'), 3)).toBeGreaterThan(dull.sellTotal(offer(dull, 'la'), 3));
    const before = sharp.sellTotal(offer(sharp, 'la'), 1);
    sharp.move('la', 20);
    expect(sharp.sellTotal(offer(sharp, 'la'), 1)).toBeLessThan(before);
    const state = { at: 1, delta: { la: 40 } };
    recover(state, 2);
    expect(state.delta.la).toBeCloseTo(34);
    recover(state, 60);
    expect(state.delta).toEqual({});
  });

  it('compra e vende na localidade, e o save guarda tudo', () => {
    let saved: GameState | null = null;
    const s = new WorldSession(createNewGameState(), (x) => (saved = JSON.parse(JSON.stringify(x))));
    const place = s.cityHere!.id;
    expect(s.trade('water', 5)).toBe(true);
    expect(s.supplies.water).toBeCloseTo(17);
    expect(s.state.money).toBeLessThan(500);
    expect(s.trade('la', 3)).toBe(true);
    expect(s.cargo.weight).toBeCloseTo(15 + 5 + 3);
    expect(s.trade('la', -4)).toBe(false);
    expect(s.trade('la', 1.5)).toBe(false);
    expect(s.trade('queijo-vaca', 9999)).toBe(false);
    expect(s.trade('la', -3)).toBe(true);
    expect(s.goods).toEqual({});
    expect(saved!.markets![place].delta.water).toBeCloseTo(-5);
    // Fora da localidade não há mercado.
    s.teleport(s.tileX + 12, s.tileY);
    expect(s.market).toBeNull();
    expect(s.trade('water', 1)).toBe(false);
  });

  it('a tela compra a quantidade escolhida, e Esc fecha', () => {
    const s = new WorldSession(createNewGameState(), () => {});
    const onLeave = vi.fn();
    render(<TownHud session={s} onCamp={() => {}} onLeave={onLeave} />);
    act(() => gameEvents.emit('town-open', 'mercado'));
    fireEvent.click(screen.getByText('Lã'));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Quantidade para comprar' }), { target: { value: '4' } });
    fireEvent.click(screen.getByText(/^Comprar 4 por/));
    expect(s.goods.la).toBe(4);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onLeave).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onLeave).toHaveBeenCalledOnce();
  });
});
