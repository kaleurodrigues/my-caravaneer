import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { act } from 'react';
import { foodFacts, type FoodId, FOODS } from '../src/game/items/foods';
import { GOOD_IDS } from '../src/game/items/goods';
import { PRODUCTS, productById } from '../src/game/items/products';
import { CHAIN, FACTION_TRADE, FORBIDDEN, Market, recover, tradeOf } from '../src/game/world/market';
import { FACTION_TRANSPORTS, shopFor, townPlaces } from '../src/game/world/shops';
import { WorldSession } from '../src/game/world/session';
import { createNewGameState, type GameState } from '../src/save/saveManager';
import { gameEvents } from '../src/game/events';
import { FACTIONS, SETTLEMENT_TYPES, getWorldMap, type SettlementType } from '../src/game/world/worldMap';
import { ITEMS, inProgress, itemById, wearable } from '../src/game/items/items';
import { MarketScreen } from '../src/ui/MarketScreen';
import { TownHud } from '../src/ui/TownHud';

afterEach(cleanup);

type F = keyof typeof FACTION_TRADE;
const market = (faction: F, cunning = 4, type: SettlementType = 'vilarejo-grande') => new Market({ id: 'teste', faction }, type, { at: 1, delta: {} }, cunning);
const offer = (m: Market, id: string) => m.offer(productById(id)!)!;
const villages = getWorldMap().settlements.filter((s) => s.type !== 'cidade');
/** Mercado de um vilarejo do mapa que produz o produto. */
const maker = (faction: F, id: string) => {
  const place = villages.find((s) => s.faction === faction && tradeOf(faction, s.type, s.id).makes.includes(id))!;
  return new Market(place, place.type, { at: 1, delta: {} }, 4);
};

describe('mercado', () => {
  it('todo produto tem preço, e as listas das facções só citam produtos que existem', () => {
    expect(GOOD_IDS).toHaveLength(29);
    for (const p of PRODUCTS) expect(p.price, p.id).toBeGreaterThan(0);
    const listed = Object.values(FACTION_TRADE).flatMap((t) => [...t.makes, ...t.needs]);
    for (const id of [...listed, ...Object.values(FORBIDDEN).flat()]) expect(productById(id), id).toBeTruthy();
  });

  it('quem produz vende barato e quem precisa paga mais: há lucro na rota', () => {
    const [from, to] = [maker('nomades', 'pele'), market('xerifes')];
    expect(to.sellTotal(offer(to, 'pele'), 5)).toBeGreaterThan(1.3 * from.buyTotal(offer(from, 'pele'), 5));
    expect(to.offer(productById('alcool')!)).toBeNull();
    expect(productById('carne-humana')).toBeUndefined();
  });

  it('cada produto tem uma loja certa só, e o Armazém cobre a loja que falta', () => {
    const p = (id: string) => productById(id)!;
    expect(['la', 'feijao', 'hay', 'medicine', 'capacete-militar', 'mosin-nagant', 'camelo'].map((id) => shopFor(p(id), ['mercado', 'armazem']))).toEqual(
      ['mercado', 'mercado', 'mercado', 'armazem', 'armazem', 'armazem', 'armazem'],
    );
    expect(shopFor(p('mosin-nagant'), ['mercado', 'armazem', 'armas'])).toBe('armas');
    expect(shopFor(p('camelo'), ['mercado', 'armazem', 'transportes'])).toBe('transportes');
    for (const faction of Object.keys(FACTION_TRADE) as F[]) {
      const m = market(faction);
      const shops = (['mercado', 'armazem', 'armas', 'transportes'] as const).filter((id) => m.places.includes(id));
      const sold = shops.flatMap((shop) => {
        const list = m.offers(shop, () => 1);
        expect(m.offers(shop, () => 0).length, `${faction} ${shop}`).toBeGreaterThan(0);
        // Toda loja lista tudo o que o jogador carrega; só uma delas é a loja certa de cada produto.
        expect(list.length).toBe(PRODUCTS.length - (FORBIDDEN[faction]?.length ?? 0));
        return list.filter((o) => !o.wrong).map((o) => o.product.id);
      });
      expect(new Set(sold).size).toBe(sold.length);
      expect(sold.length).toBe(PRODUCTS.length - (FORBIDDEN[faction]?.length ?? 0));
    }
  });

  it('o tier decide as lojas, e a facção o que elas vendem', () => {
    expect(townPlaces('vilarejo-pequeno')).toEqual(['mercado', 'armazem']);
    expect(townPlaces('cidade')).toHaveLength(8);
    const sells = (f: F, type: SettlementType, shop: 'transportes' | 'armas' | 'mercado' | 'armazem') => market(f, 4, type).offers(shop, () => 0).map((o) => o.product.id);
    for (const f of FACTIONS) {
      // Nenhuma loja abre vazia, e a cidade vende tudo que é da facção.
      for (const type of SETTLEMENT_TYPES) {
        for (const shop of ['mercado', 'armazem', 'armas', 'transportes'] as const) {
          if (townPlaces(type).includes(shop)) expect(sells(f, type, shop).length, `${f} ${type} ${shop}`).toBeGreaterThan(0);
        }
      }
      expect(sells(f, 'cidade', 'transportes').sort()).toEqual([...FACTION_TRANSPORTS[f]].sort());
    }
    expect(sells('nomades', 'vilarejo-medio', 'transportes')).not.toContain('camelo');
    expect(sells('nomades', 'vilarejo-grande', 'transportes')).toContain('camelo');
    // Sem a loja, o Armazém compra mas não vende.
    expect(sells('nomades', 'vilarejo-pequeno', 'armazem')).not.toContain('burro');
    // O produto final só sai barato na cidade, que fabrica.
    expect(sells('xerifes', 'vilarejo-pequeno', 'mercado')).not.toContain('camisa');
    expect(sells('xerifes', 'cidade', 'mercado')).toContain('camisa');
  });

  it('há lucro em levar a matéria-prima do vilarejo para a cidade da mesma facção', () => {
    const [from, to] = [maker('aguadeiros', 'algodao'), market('aguadeiros', 4, 'cidade')];
    expect(to.sellTotal(offer(to, 'algodao'), 10)).toBeGreaterThan(1.3 * from.buyTotal(offer(from, 'algodao'), 10));
  });

  it('cada vilarejo trabalha num ramo, e um vizinho da mesma facção paga bem pelo que ele vende', () => {
    for (const f of FACTIONS) {
      const { branches, city, inputs } = CHAIN[f];
      // Todo produto da facção sai de um ramo, da cidade ou de uma loja de animais, veículos ou armas.
      for (const id of FACTION_TRADE[f].makes) {
        const p = productById(id)!;
        expect([...branches.flat(), ...city].includes(id) || p.category === 'transportes' || p.category === 'equipamentos', `${f} ${id}`).toBe(true);
      }
      // A cidade paga bem pelo que usa para fabricar.
      const town = tradeOf(f, 'cidade');
      for (const id of inputs) expect([...town.needs, ...town.uses], `${f} cidade ${id}`).toContain(id);
      const mine = villages.filter((s) => s.faction === f);
      for (const s of mine) {
        const here = tradeOf(f, s.type, s.id);
        const goods = here.makes.filter((id) => branches.flat().includes(id));
        expect(goods.length, s.name).toBeGreaterThan(0);
        expect(here.makes.filter((id) => [...here.needs, ...here.wants].includes(id)), s.name).toEqual([]);
        // Entre as três vizinhas mais próximas, alguma paga bem por algo daqui.
        const near = mine
          .filter((x) => x !== s)
          .sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))
          .slice(0, 3);
        expect(near.some((x) => tradeOf(f, x.type, x.id).wants.some((id) => goods.includes(id))), s.name).toBe(true);
      }
    }
    // O vilarejo vende barato ao vizinho que precisa, com lucro.
    const from = maker('nomades', 'carne-bovina');
    const buyer = villages.find((x) => x.faction === 'nomades' && tradeOf('nomades', x.type, x.id).wants.includes('carne-bovina'))!;
    const to = new Market(buyer, buyer.type, { at: 1, delta: {} }, 4);
    expect(from.place.id).not.toBe(to.place.id);
    expect(to.offer(productById('carne-bovina')!)!.role).toBe('wants');
    expect(to.sellTotal(offer(to, 'carne-bovina'), 5)).toBeGreaterThan(1.1 * from.buyTotal(offer(from, 'carne-bovina'), 5));
    // A falta leve paga menos que a falta cheia de outra facção.
    const far = market('legiao');
    expect(far.sellTotal(offer(far, 'carne-bovina'), 5)).toBeGreaterThan(to.sellTotal(offer(to, 'carne-bovina'), 5) * 1.1);
  });

  it('toda loja compra de tudo, mas a loja errada paga a metade e não vende o que não é dela', () => {
    const m = maker('nomades', 'la');
    const la = productById('la')!;
    const [right, wrong] = [m.offer(la, 'mercado')!, m.offer(la, 'armazem')!];
    expect([right.wrong, wrong.wrong, wrong.stock]).toEqual([undefined, true, 0]);
    expect(right.stock).toBeGreaterThan(0);
    expect(m.sellTotal(wrong, 3)).toBeCloseTo(m.sellTotal(right, 3) / 2, 1);
    // Na lista de cada loja entra o que é dela e tudo o que o jogador carrega.
    const held = (id: string) => (x: { id: string }) => (x.id === id ? 5 : 0);
    expect(m.offers('armazem', held('la')).find((o) => o.product.id === 'la')?.wrong).toBe(true);
    expect(m.offers('armazem', () => 0).some((o) => o.product.id === 'la')).toBe(false);
    expect(m.offers('mercado', () => 0).some((o) => o.product.id === 'la')).toBe(true);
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
    // O negócio inteiro fecha de uma vez ou não muda nada; o ensaio nunca muda.
    const money = s.state.money;
    const water = s.supplies.water;
    expect(s.barter({ water: 2 }, { la: 2 }, true)).toBe(true);
    expect([s.state.money, s.supplies.water, s.goods.la]).toEqual([money, water, undefined]);
    expect(s.barter({ water: 2 }, { la: 2, 'queijo-vaca': 9999 })).toBe(false);
    expect([s.state.money, s.supplies.water, s.goods.la]).toEqual([money, water, undefined]);
    expect(s.barter({ water: 2 }, { la: 2 })).toBe(true);
    expect([s.supplies.water, s.goods.la]).toEqual([water - 2, 2]);
    expect(s.barter({ la: 2 }, { water: 2 })).toBe(true);
    expect(s.goods).toEqual({});
    expect(saved!.markets![place].delta.water).toBeCloseTo(-5);
    // Fora da localidade não há mercado.
    s.teleport(s.tileX + 12, s.tileY);
    expect(s.market).toBeNull();
    expect(s.trade('water', 1)).toBe(false);
  });

  it('guarda o preço médio de compra do que ainda está com a caravana', () => {
    let saved: GameState | null = null;
    const s = new WorldSession(createNewGameState(), (x) => (saved = JSON.parse(JSON.stringify(x))));
    const wool = productById('la')!;
    const water = productById('water')!;
    // O que veio de graça não tem preço de compra.
    expect(s.averagePaid(water)).toBeNull();
    const start = s.state.money;
    expect(s.trade('la', 3)).toBe(true);
    expect(s.trade('la', 5)).toBe(true);
    const average = (start - s.state.money) / 8;
    expect(s.averagePaid(wool)).toBeCloseTo(average, 6);
    // Ensaio e negócio recusado não mexem no registro, e a venda de uma parte não muda a média.
    expect(s.barter({ la: 2 }, { water: 2 }, true)).toBe(true);
    expect(s.barter({ la: 2 }, { water: 2, 'queijo-vaca': 9999 })).toBe(false);
    expect(s.state.bought!.la.units).toBe(8);
    expect(s.averagePaid(water)).toBeNull();
    expect(s.trade('la', -5)).toBe(true);
    expect(s.averagePaid(wool)).toBeCloseTo(average, 6);
    expect(new WorldSession(saved!, () => {}).averagePaid(wool)).toBeCloseTo(average, 6);
    // Acabou tudo: a próxima compra começa a conta de novo.
    s.discardGood('la', 3);
    expect(s.averagePaid(wool)).toBeNull();
    const before = s.state.money;
    expect(s.trade('la', 1)).toBe(true);
    expect(s.averagePaid(wool)).toBeCloseTo(before - s.state.money, 6);
    // O que o membro veste continua sendo dele, com o preço pago.
    s.items['camisa-lona'] = 1;
    s.state.bought!['camisa-lona'] = { units: 1, total: 12 };
    const shirt = s.members[0].equipment!;
    for (const slot of Object.keys(shirt)) delete shirt[slot as keyof typeof shirt];
    expect(s.equip(0, 'camisa-lona')).toBe(true);
    expect(s.averagePaid(productById('camisa-lona')!)).toBe(12);
  });

  it('os detalhes avisam se a venda dá lucro ou prejuízo', () => {
    const s = new WorldSession(createNewGameState(), () => {});
    s.trade('la', 2);
    render(<TownHud session={s} onCamp={() => {}} onLeave={() => {}} />);
    act(() => gameEvents.emit('town-open', 'mercado'));
    const row = () => [...document.querySelectorAll('.market-mine .market-item')].find((b) => b.textContent!.includes('Lã'))!;
    const tip = () => document.querySelector('.market-gain');
    const look = (total: number) => {
      s.state.bought!.la.total = total;
      fireEvent.mouseLeave(row());
      fireEvent.mouseEnter(row());
    };
    look(200);
    expect(tip()!.textContent).toContain('Prejuízo por unidade-$ 9');
    look(0.02);
    expect(tip()!.textContent).toContain('Lucro por unidade+$ 0,');
    // Sem preço de compra, e do lado da loja, não há aviso.
    delete s.state.bought!.la;
    fireEvent.mouseLeave(row());
    fireEvent.mouseEnter(row());
    expect(tip()).toBeNull();
  });

  it('os detalhes do alimento mostram as informações nutricionais, dos dois lados da loja', () => {
    const s = new WorldSession(createNewGameState(), () => {});
    render(<TownHud session={s} onCamp={() => {}} onLeave={() => {}} />);
    act(() => gameEvents.emit('town-open', 'mercado'));
    for (const side of ['.market-mine', '.market-theirs']) {
      const foods = PRODUCTS.filter((p) => p.category === 'alimentos');
      const button = [...document.querySelectorAll(`${side} .market-item`)].find((b) => foods.some((p) => b.children[1].textContent === p.name))!;
      const food = foods.find((p) => p.name === button.children[1].textContent)!;
      fireEvent.mouseEnter(button);
      const text = screen.getByRole('tooltip').textContent;
      for (const [label, value] of foodFacts(food.id as FoodId)) expect(text).toContain(label + value);
      fireEvent.mouseLeave(button);
    }
  });

  it('a tela compra a quantidade escolhida, e Esc fecha', () => {
    const s = new WorldSession(createNewGameState(), () => {});
    const onLeave = vi.fn();
    render(<TownHud session={s} onCamp={() => {}} onLeave={onLeave} />);
    act(() => gameEvents.emit('town-open', 'mercado'));
    const before = s.state.money;
    // Cada lado filtra por conta própria: a carga inicial tem alimentos e suprimentos.
    const mine = screen.getByRole('group', { name: 'Filtrar a sua carga' });
    expect([...mine.querySelectorAll('button')].map((b) => b.title)).toEqual(['Tudo', 'Alimentos', 'Suprimentos']);
    expect(screen.queryByRole('group', { name: 'Filtrar a loja' })).toBeNull();
    fireEvent.click(mine.querySelectorAll('button')[1]);
    expect(document.querySelector('.market-mine .market-shelf')!.textContent).not.toContain('Água');
    expect(document.querySelector('.market-theirs .market-shelf')!.textContent).toContain('Água');
    fireEvent.click(mine.querySelectorAll('button')[0]);
    // Nada muda até Negociar: a lã vai para a cesta de baixo e a água, que é sua, para a de cima.
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Negociar' }).disabled).toBe(true);
    fireEvent.click(screen.getByText('Lã'));
    // Botões rápidos: de 1, +10 vai para 10; depois soma, e para no que há na loja.
    const amount = screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Quantidade' });
    fireEvent.click(screen.getByRole('button', { name: '+10' }));
    expect(amount.value).toBe('10');
    fireEvent.click(screen.getByRole('button', { name: '+50' }));
    expect(amount.value).toBe('60');
    fireEvent.change(amount, { target: { value: String(Number(amount.max) - 3) } });
    fireEvent.click(screen.getByRole('button', { name: '+10' }));
    expect(amount.value).toBe(amount.max);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: '+10' }).disabled).toBe(true);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Quantidade' }), { target: { value: '4' } });
    fireEvent.click(screen.getByText('Confirmar'));
    expect(s.goods.la).toBeUndefined();
    expect(screen.getByLabelText('Saldo do negócio').textContent).toMatch(/^Você paga \$ /);
    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Tirar Lã da cesta' }));
    expect(screen.getByRole('tooltip').textContent).toContain('Valor total de 4');
    fireEvent.mouseLeave(screen.getByRole('button', { name: 'Tirar Lã da cesta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Negociar' }));
    expect(s.goods.la).toBe(4);
    expect(s.state.money).toBeLessThan(before);
    // Tirar da cesta desfaz, e o que não cabe no dinheiro acende o aviso e trava o botão.
    fireEvent.click(screen.getByText('Lã', { selector: '.market-theirs span' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Quantidade' }), { target: { value: '9999' } });
    fireEvent.click(screen.getByText('Confirmar'));
    expect(screen.getByRole('status', { name: 'Dinheiro insuficiente: sim' })).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Negociar' }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Tirar Lã da cesta' }));
    expect(screen.getByRole('status', { name: 'Dinheiro insuficiente: não' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onLeave).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onLeave).toHaveBeenCalledOnce();
  });
});

describe('itens em produção (WIP)', () => {
  /** Uma partida parada numa cidade da Legião, que tem loja de armas. */
  const inCity = () => {
    const s = new WorldSession({ ...createNewGameState(), money: 90000 } as GameState, () => {});
    const city = getWorldMap().settlements.find((x) => x.faction === 'legiao' && x.type === 'cidade')!;
    s.teleport(city.x, city.y);
    return s;
  };

  it('arma ou armadura sem desenho no boneco está em produção; o resto não', () => {
    for (const i of ITEMS) expect(inProgress(i), i.id).toBe(i.slot !== undefined && !wearable(i));
    expect(inProgress(itemById('capacete-militar')!)).toBe(true);
    expect(inProgress(itemById('camisa-lona')!)).toBe(false);
    expect(inProgress(itemById('7.62x39-fmj')!)).toBe(false);
  });

  it('não pode ser comprado, nem na troca, mas pode ser vendido', () => {
    const s = inCity();
    const wip = ITEMS.find((i) => i.kind === 'armadura' && inProgress(i) && (s.market!.offer(productById(i.id)!)?.stock ?? 0) > 0)!;
    expect(s.trade(wip.id, 1)).toBe(false);
    expect(s.barter({}, { [wip.id]: 1 })).toBe(false);
    expect(s.state.money).toBe(90000);
    s.items[wip.id] = 1;
    expect(s.trade(wip.id, -1)).toBe(true);
    expect(s.state.money).toBeGreaterThan(90000);
    expect(s.trade('7.62x39-fmj', 1)).toBe(true);
    // A Mosin já está pronta no homem, e continua bloqueada para um corpo sem o desenho dela.
    expect(s.trade('mosin-nagant', 1)).toBe(true);
    s.members[0].appearance.body = 'feminino';
    expect(s.trade('mosin-nagant', 1)).toBe(false);
  });

  it('as calorias acompanham os alimentos depois de simular, recusar e fechar um negócio', () => {
    const s = inCity();
    const food = () => Object.entries(s.foods).reduce((n, [id, kg]) => n + kg * FOODS[id as FoodId].kcal, 0);
    const start = s.supplies.food;
    const water = s.supplies.water;
    expect(s.barter({}, { feijao: 10, water: 5 }, true)).toBe(true); // só simula, como a tela faz a cada mudança
    expect([s.supplies.food, s.supplies.water]).toEqual([start, water]);
    expect(s.barter({}, { feijao: 10, 'caminhao': 99 })).toBe(false); // não cabe: desfaz
    expect(s.supplies.food).toBe(start);
    expect(s.barter({}, { feijao: 10 })).toBe(true);
    expect(s.supplies.food).toBeCloseTo(start + 3100);
    expect(s.supplies.food).toBeCloseTo(food());
    s.wait(24, 'Teste');
    for (let i = 0; i < 4000 && s.activity.kind !== 'idle'; i++) s.tick(0.1);
    expect(s.supplies.food).toBeLessThan(start + 3100 - 1000); // comer também baixa o total
    expect(s.supplies.food).toBeCloseTo(food());
  });

  it('a loja mostra o cadeado e o aviso, e o clique não põe na cesta', () => {
    const s = inCity();
    render(<MarketScreen session={s} market={s.market!} shop="armas" placeName="Teste" onClose={() => {}} />);
    const shelf = screen.getByRole('region', { name: 'Estoque da loja' });
    const card = within(shelf).getAllByRole('button').find((b) => b.classList.contains('wip'))!;
    expect(card.textContent).toContain('WIP');
    expect(within(card).getByAltText('Bloqueado')).toBeTruthy();
    fireEvent.mouseEnter(card);
    expect(screen.getByRole('tooltip').textContent).toContain('work in progress');
    fireEvent.click(card);
    expect(within(screen.getByRole('group', { name: 'O que você leva' })).queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryByRole('group', { name: /^Quantidade de/ })).toBeNull();
  });
});
