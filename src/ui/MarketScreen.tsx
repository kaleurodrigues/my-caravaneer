import { useState } from 'react';
import { MAX_TRANSPORTS } from '../game/camp/limits';
import { foodFacts } from '../game/items/foods';
import { ITEM_KINDS, itemById } from '../game/items/items';
import { isSmallArt, productArt } from './productArt';
import type { Product } from '../game/items/products';
import { TRANSPORTS, cartFactor, transportCount } from '../game/items/transports';
import type { Market, Offer } from '../game/world/market';
import { SHOP_LABELS, type ShopId } from '../game/world/shops';
import type { Basket, WorldSession } from '../game/world/session';
import { HudButton } from './hudParts';

interface Props {
  session: WorldSession;
  market: Market;
  shop: ShopId;
  placeName: string;
  onClose: () => void;
}

/** O tipo do produto para o filtro: o do item, o do transporte ou a própria categoria. */
function sort(p: Product): string {
  if (p.category === 'equipamentos') return itemById(p.id)!.kind;
  if (p.category === 'transportes') return TRANSPORTS[p.transport].kind;
  return p.category;
}

/** Filtros da loja, um por tipo de coisa, como no Caravaneer. Cada lado só mostra os que têm produto. */
const CATEGORIES: { id: string; label: string; sorts: string[] }[] = [
  { id: 'tudo', label: 'Tudo', sorts: [] },
  { id: 'comercio', label: 'Comércio', sorts: ['comercio'] },
  { id: 'alimentos', label: 'Alimentos', sorts: ['alimentos'] },
  { id: 'suprimentos', label: 'Suprimentos', sorts: ['suprimentos'] },
  { id: 'recipientes', label: 'Recipientes', sorts: ['recipiente'] },
  { id: 'aparelhos', label: 'Aparelhos', sorts: ['aparelho'] },
  { id: 'ferramentas', label: 'Ferramentas', sorts: ['ferramenta'] },
  { id: 'diversos', label: 'Diversos', sorts: ['diverso'] },
  { id: 'armas', label: 'Armas de longe e explosivos', sorts: ['arma-distancia', 'explosivo'] },
  { id: 'municao', label: 'Munição', sorts: ['municao'] },
  { id: 'brancas', label: 'Armas brancas', sorts: ['arma-branca'] },
  { id: 'armaduras', label: 'Armaduras e roupas', sorts: ['armadura', 'roupa'] },
  { id: 'acessorios', label: 'Acessórios de arma', sorts: ['acessorio'] },
  { id: 'socorros', label: 'Primeiros socorros', sorts: ['primeiros-socorros'] },
  { id: 'animais', label: 'Animais', sorts: ['animal', 'herd'] },
  { id: 'carrocas', label: 'Carroças', sorts: ['cart'] },
  { id: 'veiculos', label: 'Veículos', sorts: ['vehicle'] },
];

const ROLE: Record<Offer['role'], string> = { makes: 'Produzido aqui', needs: 'Em falta aqui', uses: 'Usado na produção daqui', wants: 'Procurado aqui', normal: '' };

const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const cash = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const weight = (n: number) => (n > 0 && n < 1 ? `${num(n * 1000)} g` : `${num(n)} kg`);

/** O que interessa saber de cada produto antes de negociar. */
function facts(p: Product): [label: string, value: string][] {
  if (p.category === 'equipamentos') {
    const item = itemById(p.id)!;
    const stats = Object.entries(item.stats ?? {}).map(([label, value]): [string, string] => [label, typeof value === 'number' ? num(value) : value]);
    return [['Tipo de item', ITEM_KINDS[item.kind]], ...stats.filter(([label]) => label !== 'Tipo')];
  }
  if (p.category === 'alimentos') return foodFacts(p.food);
  if (p.category !== 'transportes') return [];
  const t = TRANSPORTS[p.transport];
  if (t.kind === 'cart') return [['Leva até', `${num(t.load)} kg`], ['Multiplica a carga do animal por', num(cartFactor(p.transport))]];
  if (t.kind === 'herd') return [['Feno por dia', `${num(t.hay)} kg`], ['Água por dia', `${num(t.water)} L`], ['Animal de criação', 'não carrega']];
  const load: [string, string] = ['Carrega', `${num(t.load)} kg`];
  if (t.kind === 'vehicle') return [load, ['Combustível em 100 km', `${num(t.fuel)} L`]];
  return [load, ['Feno por dia', `${num(t.hay)} kg`], ['Água por dia', `${num(t.water)} L`]];
}

/** Quadro da arte do produto. Os que ainda não têm desenho ficam com o quadro vazio, à espera dele. */
function Art({ product }: { product: Product }) {
  const src = productArt(product.id);
  return <span className="market-art">{src && <img className={isSmallArt(product.id) ? undefined : 'smooth'} src={src} alt="" loading="lazy" />}</span>;
}

type Side = 'give' | 'take';
/** De onde o mouse está olhando o produto: nas prateleiras ou numa das cestas. */
interface Look {
  id: string;
  side: Side;
  basket: boolean;
}

/** Luz de aviso: acesa quando o negócio esbarra nesse limite. */
function Lamp({ on, children }: { on: boolean; children: string }) {
  return (
    <span className={`market-lamp${on ? ' on' : ''}`} role="status" aria-label={`${children}: ${on ? 'sim' : 'não'}`}>
      {children}
      <i />
    </span>
  );
}

/** Aumentos rápidos da quantidade. */
const STEPS = [10, 50, 100];

/** Quanto pôr na cesta, para o que vem em mais de uma unidade. */
function Amount({ offer, max, start, total, onDone, onCancel }: { offer: Offer; max: number; start: number; total: (n: number) => number; onDone: (n: number) => void; onCancel: () => void }) {
  const [chosen, setChosen] = useState(Math.min(max, Math.max(1, start)));
  const n = Math.min(chosen, max);
  return (
    <div className="hud-plate market-ask" role="group" aria-label={`Quantidade de ${offer.product.name}`}>
      <strong className="cargo-name">{offer.product.name}</strong>
      <div className="market-amount">
        <input type="range" aria-label="Quanto" min={1} max={max} value={n} onChange={(e) => setChosen(Number(e.target.value))} />
        <input type="number" aria-label="Quantidade" min={1} max={max} value={n} onChange={(e) => setChosen(Math.min(max, Math.max(1, Math.floor(Number(e.target.value)) || 1)))} />
      </div>
      {max > STEPS[0] && (
        <div className="market-steps">
          {STEPS.filter((step, i) => i === 0 || step < max).map((step) => (
            // A janela abre em 1: dali, +10 vai para 10, e não para 11.
            <HudButton key={step} title={`Aumentar ${step}`} className="small" disabled={n >= max} onClick={() => setChosen(Math.min(max, n === 1 ? step : n + step))}>
              +{step}
            </HudButton>
          ))}
        </div>
      )}
      <div className="camp-row">
        <span>
          {num(n)} de {num(max)}
        </span>
        <strong className="num">$ {cash(total(n))}</strong>
      </div>
      <div className="market-ask-buttons">
        <HudButton title="Cancelar" onClick={onCancel}>
          Cancelar
        </HudButton>
        <HudButton title="Pôr na cesta" onClick={() => onDone(n)}>
          Confirmar
        </HudButton>
      </div>
    </div>
  );
}

/**
 * Tela cheia de uma loja, em forma de troca: a sua carga à esquerda, a loja à direita e as duas cestas no
 * meio. Em cima vai o que você entrega e embaixo o que leva; nada muda até Negociar.
 */
export function MarketScreen({ session, market, shop, placeName, onClose }: Props) {
  /** Cada lado tem o seu filtro de categoria. */
  const [chosen, setChosen] = useState<Record<Side, string>>({ give: 'tudo', take: 'tudo' });
  const [give, setGive] = useState<Basket>({});
  const [take, setTake] = useState<Basket>({});
  const [asking, setAsking] = useState<{ id: string; side: Side } | null>(null);
  const [look, setLook] = useState<Look | null>(null);

  const all = market.offers(shop, (p) => session.holding(p));
  const byId = new Map(all.map((o) => [o.product.id, o]));
  const has = (side: Side, o: Offer) => (side === 'give' ? session.holding(o.product) : o.stock) > 0;
  /** Categorias que o lado tem, e a escolhida; se ela sumiu, volta para Tudo. */
  const filterOf = (side: Side) => {
    const categories = CATEGORIES.filter((c) => c.id === 'tudo' || all.some((o) => has(side, o) && c.sorts.includes(sort(o.product))));
    return { categories, filter: categories.find((c) => c.id === chosen[side]) ?? CATEGORIES[0] };
  };
  const { money } = session.state;
  const { weight: load, limit } = session.cargo;

  const price = (side: Side, o: Offer, n: number) => (side === 'give' ? market.sellTotal(o, n) : market.buyTotal(o, n));
  const max = (side: Side, o: Offer) => (side === 'give' ? session.sellable(o.product) : Math.min(o.stock, session.room(o.product)));
  const entries = (basket: Basket) => Object.entries(basket).flatMap(([id, n]) => (byId.has(id) ? [{ offer: byId.get(id)!, n }] : []));
  const sum = (side: Side, what: 'price' | 'weight') =>
    entries(side === 'give' ? give : take).reduce((total, { offer, n }) => total + (what === 'price' ? price(side, offer, n) : offer.product.weight * n), 0);

  const gets = sum('give', 'price');
  const pays = sum('take', 'price');
  const net = Math.round((gets - pays) * 100) / 100;
  const after = load - sum('give', 'weight') + sum('take', 'weight');
  const empty = !Object.keys(give).length && !Object.keys(take).length;
  const noMoney = money + net < -1e-9;
  const overload = !empty && after > limit + 1e-9;
  /** O negócio não cabe por outro motivo: falta lugar para transporte ou animal para a carroça. */
  const noRoom = !empty && !noMoney && !session.barter(give, take, true, shop);

  const without = (basket: Basket, id: string): Basket => Object.fromEntries(Object.entries(basket).filter(([key]) => key !== id));
  const put = (side: Side, id: string, n: number) => {
    const [mine, other] = side === 'give' ? [setGive, setTake] : [setTake, setGive];
    mine((b) => ({ ...b, [id]: n }));
    // O mesmo produto não fica nas duas cestas.
    other((b) => without(b, id));
    setAsking(null);
  };
  const drop = (side: Side, id: string) => {
    (side === 'give' ? setGive : setTake)((b) => without(b, id));
    setLook(null);
  };
  const pick = (side: Side, o: Offer) => {
    const most = max(side, o);
    if (most < 1) return;
    if (most === 1) put(side, o.product.id, 1);
    else setAsking({ id: o.product.id, side });
  };
  const clear = () => {
    setGive({});
    setTake({});
    setAsking(null);
  };
  const deal = () => {
    if (session.barter(give, take, false, shop)) clear();
  };
  const watch = (id: string, side: Side, basket: boolean) => ({
    onMouseEnter: () => setLook({ id, side, basket }),
    onMouseLeave: () => setLook(null),
    onFocus: () => setLook({ id, side, basket }),
    onBlur: () => setLook(null),
  });

  /** Uma prateleira: a sua carga ou o estoque da loja. */
  const shelf = (side: Side) => {
    const basket = side === 'give' ? give : take;
    const { categories, filter } = filterOf(side);
    const rows = all.filter((o) => has(side, o) && (side === 'take' || filter.id === 'tudo' || filter.sorts.includes(sort(o.product))));
    return (
      <>
        {/* Só a sua carga tem filtro; a loja mostra tudo. Com uma categoria só, não há o que filtrar. */}
        {side === 'give' && categories.length > 2 && (
          <div className="market-filter" role="group" aria-label={side === 'give' ? 'Filtrar a sua carga' : 'Filtrar a loja'}>
            {categories.map((c) => (
              <button key={c.id} className={`equip-item${c === filter ? ' on' : ''}`} title={c.label} aria-label={c.label} aria-pressed={c === filter} onClick={() => setChosen((now) => ({ ...now, [side]: c.id }))}>
                <img src={`${import.meta.env.BASE_URL}sprites/loja/icone-${c.id}.png`} alt="" />
              </button>
            ))}
          </div>
        )}
        <div className="equip-scroll market-shelf">
        {rows.map((o) => {
          const { product: p } = o;
          const have = side === 'give' ? session.holding(p) : o.stock;
          const wip = side === 'take' && session.isWip(p);
          const blocked = !wip && max(side, o) < 1;
          return (
            <button
              key={p.id}
              className={`equip-item market-item${basket[p.id] ? ' on' : ''}${wip ? ' wip' : ''}`}
              disabled={blocked}
              // Sem `disabled`, para os detalhes com o aviso ainda abrirem com o mouse em cima.
              aria-disabled={wip || undefined}
              title={blocked ? (side === 'give' ? 'Está puxando uma carroça: venda a carroça antes.' : 'Não há lugar para mais um na caravana.') : undefined}
              onClick={() => pick(side, o)}
              {...watch(p.id, side, false)}
            >
              <Art product={p} />
              <span>{p.name}</span>
              {wip && (
                <span className="market-wip">
                  <img src={`${import.meta.env.BASE_URL}sprites/loja/bloqueado.png`} alt="Bloqueado" />
                  WIP
                </span>
              )}
              <span className={`market-item-line${o.wrong ? ' market-wrong' : ''}`}>
                <span>x{num(have - (basket[p.id] ?? 0))}</span>
                <span className={side === 'take' && o.role === 'makes' ? 'market-cheap' : side === 'give' && o.role !== 'makes' && o.role !== 'normal' ? 'market-dear' : ''}>$ {cash(price(side, o, 1))}</span>
              </span>
            </button>
          );
        })}
          {!rows.length && <p className="equip-muted">{side === 'give' ? 'Você não tem nada que esta loja compre.' : 'Nada à venda.'}</p>}
        </div>
      </>
    );
  };

  /** Uma cesta: o que vai mudar de mãos quando o negócio fechar. */
  const basketOf = (side: Side) => {
    const list = entries(side === 'give' ? give : take);
    return (
      <div className="equip-scroll market-basket" aria-label={side === 'give' ? 'O que você entrega' : 'O que você leva'} role="group">
        {list.map(({ offer, n }) => (
          <button key={offer.product.id} className="equip-item market-tile" aria-label={`Tirar ${offer.product.name} da cesta`} onClick={() => drop(side, offer.product.id)} {...watch(offer.product.id, side, true)}>
            <Art product={offer.product} />
            <span>{offer.product.name}</span>
            <strong>x{num(n)}</strong>
          </button>
        ))}
        {!list.length && <p className="equip-muted">{side === 'give' ? 'Clique no que é seu, à esquerda, para entregar à loja.' : 'Clique no que é da loja, à direita, para levar.'}</p>}
      </div>
    );
  };

  const seen = look && byId.get(look.id);
  const seenN = look?.basket ? ((look.side === 'give' ? give : take)[look.id] ?? 1) : 1;
  const seenPaid = seen ? session.averagePaid(seen.product) : null;
  /** Ganho (ou perda) de vender o produto sob o mouse: uma unidade ou, na cesta, todas as que estão nela. */
  const gain = seen && look?.side === 'give' && seenPaid !== null ? Math.round((price('give', seen, seenN) - seenPaid * seenN) * 100) / 100 : null;
  const asked = asking && byId.get(asking.id);

  return (
    <div className="hud-plate equip-screen market-screen" role="dialog" aria-label={SHOP_LABELS[shop]}>
      <div className="equip-top">
        <div className="hud-title game-menu-title">
          {SHOP_LABELS[shop]} de {placeName}
        </div>
        <HudButton title="Sair (Esc)" onClick={onClose}>
          Sair
        </HudButton>
      </div>

      <section className="equip-panel market-mine" aria-label="Sua carga">
        <h3>Sua caravana</h3>
        <div className="camp-row">
          <span>Dinheiro</span>
          <strong className="num">$ {cash(money)}</strong>
        </div>
        <div className="camp-row">
          <span>Carga</span>
          <span className={`num${load > limit ? ' short' : ''}`}>
            {num(load)} de {num(limit)} kg
          </span>
        </div>
        {all.some((o) => o.product.category === 'transportes') && (
          <div className="camp-row">
            <span>Transportes</span>
            <span className="num">
              {transportCount(session.transports)} de {MAX_TRANSPORTS}
            </span>
          </div>
        )}
        {shelf('give')}
      </section>

      <section className="equip-panel market-table" aria-label="Negociação">
        <div className="market-side">
          <div>
            <strong className="cargo-name">Você entrega</strong>
            <div className="camp-row">
              <span>Valor total</span>
              <span className="num">$ {cash(gets)}</span>
            </div>
            <div className="camp-row">
              <span>Peso total</span>
              <span className="num">{weight(sum('give', 'weight'))}</span>
            </div>
          </div>
          <div className="market-lamps">
            <Lamp on={overload}>Sobrecarga</Lamp>
            <Lamp on={noMoney}>Dinheiro insuficiente</Lamp>
            <Lamp on={noRoom}>Sem lugar na caravana</Lamp>
          </div>
        </div>
        {basketOf('give')}

        <div className="market-bar">
          <HudButton title="Esvaziar as duas cestas" onClick={clear} disabled={empty}>
            Limpar
          </HudButton>
          <div className={`market-net${noMoney ? ' short' : ''}`} aria-label="Saldo do negócio">
            {empty ? 'Monte o negócio' : net >= 0 ? `Você recebe $ ${cash(net)}` : `Você paga $ ${cash(-net)}`}
          </div>
          <HudButton title="Fechar o negócio" className="market-deal" onClick={deal} disabled={empty || noMoney || noRoom}>
            Negociar
          </HudButton>
        </div>

        {basketOf('take')}
        <div className="market-side">
          <small className="equip-muted">O preço sobe a cada unidade comprada e cai a cada unidade vendida. Volta ao normal com os dias.</small>
          <div>
            <strong className="cargo-name">Você leva</strong>
            <div className="camp-row">
              <span>Valor total</span>
              <span className="num">$ {cash(pays)}</span>
            </div>
            <div className="camp-row">
              <span>Peso total</span>
              <span className="num">{weight(sum('take', 'weight'))}</span>
            </div>
          </div>
        </div>

        {seen && look && !asked && (
          <div className={`hud-plate market-tip${facts(seen.product).length > 6 ? ' long' : ''}`} role="tooltip">
            <Art product={seen.product} />
            <strong className="cargo-name">{seen.product.name}</strong>
            {ROLE[seen.role] && <span className={seen.role === 'makes' ? 'market-cheap' : 'market-dear'}>{ROLE[seen.role]}</span>}
            {look.side === 'take' && session.isWip(seen.product) && (
              <span className="market-wip-note">
                <img src={`${import.meta.env.BASE_URL}sprites/loja/bloqueado.png`} alt="" />
                <span>
                  <strong>WIP (work in progress)</strong> Este item ainda está sendo feito e não pode ser comprado.
                </span>
              </span>
            )}
            {seen.wrong && <span className="short">Esta loja não trabalha com isso e paga só a metade.</span>}
            <div className="cargo-facts">
              <div className="camp-row">
                <span>{look.side === 'give' ? 'A loja paga por unidade' : 'Preço por unidade'}</span>
                <span className="num">$ {cash(price(look.side, seen, 1))}</span>
              </div>
              {(look.side === 'give' || seenPaid !== null) && (
                <div className="camp-row">
                  <span>Preço médio de compra</span>
                  <span className="num">{seenPaid === null ? 'sem registro' : `$ ${cash(seenPaid)}`}</span>
                </div>
              )}
              {look.basket && (
                <div className="camp-row">
                  <span>Valor total de {num(seenN)}</span>
                  <span className="num">$ {cash(price(look.side, seen, seenN))}</span>
                </div>
              )}
              {gain !== null && (
                <div className={`camp-row market-gain ${gain > 0 ? 'market-cheap' : gain < 0 ? 'short' : ''}`}>
                  <span>{`${gain < 0 ? 'Prejuízo' : 'Lucro'} ${look.basket ? `na venda de ${num(seenN)}` : 'por unidade'}`}</span>
                  <span className="num">{`${gain > 0 ? '+' : gain < 0 ? '-' : ''}$ ${cash(Math.abs(gain))}`}</span>
                </div>
              )}
              {seen.product.category !== 'transportes' && (
                <div className="camp-row">
                  <span>Peso por unidade</span>
                  <span className="num">{weight(seen.product.weight)}</span>
                </div>
              )}
              {look.basket && seen.product.category !== 'transportes' && (
                <div className="camp-row">
                  <span>Peso total</span>
                  <span className="num">{weight(seen.product.weight * seenN)}</span>
                </div>
              )}
              <div className="camp-row">
                <span>Você tem</span>
                <span className="num">{num(session.holding(seen.product))}</span>
              </div>
              <div className="camp-row">
                <span>A loja tem</span>
                <span className="num">{num(seen.stock)}</span>
              </div>
              {facts(seen.product).map(([label, value]) => (
                <div className="camp-row" key={label}>
                  <span>{label}</span>
                  <span className="num">{value}</span>
                </div>
              ))}
            </div>
            <small className="equip-muted">{look.basket ? 'Clique para tirar da cesta' : look.side === 'give' ? 'Clique para entregar à loja' : session.isWip(seen.product) ? 'Bloqueado' : 'Clique para levar'}</small>
          </div>
        )}

        {asked && asking && (
          <Amount
            key={`${asking.side}-${asking.id}`}
            offer={asked}
            max={max(asking.side, asked)}
            start={(asking.side === 'give' ? give : take)[asking.id] ?? 1}
            total={(n) => price(asking.side, asked, n)}
            onDone={(n) => put(asking.side, asking.id, n)}
            onCancel={() => setAsking(null)}
          />
        )}
      </section>

      <section className="equip-panel market-theirs" aria-label="Estoque da loja">
        <h3>{SHOP_LABELS[shop]}</h3>
        {shelf('take')}
      </section>
    </div>
  );
}
