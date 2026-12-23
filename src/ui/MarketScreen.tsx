import { useState } from 'react';
import { MAX_TRANSPORTS } from '../game/camp/limits';
import { ITEM_KINDS, itemById } from '../game/items/items';
import type { Product, ProductCategory } from '../game/items/products';
import { TRANSPORTS, cartFactor, transportCount } from '../game/items/transports';
import type { Market, Offer } from '../game/world/market';
import { SHOP_LABELS, type ShopId } from '../game/world/shops';
import type { WorldSession } from '../game/world/session';
import { HudButton } from './hudParts';

interface Props {
  session: WorldSession;
  market: Market;
  shop: ShopId;
  placeName: string;
  onClose: () => void;
}

const CATEGORIES: { id: ProductCategory | 'tudo'; label: string }[] = [
  { id: 'tudo', label: 'Tudo' },
  { id: 'suprimentos', label: 'Suprimentos' },
  { id: 'alimentos', label: 'Alimentos' },
  { id: 'comercio', label: 'Comércio' },
  { id: 'equipamentos', label: 'Equipamentos' },
  { id: 'transportes', label: 'Transportes' },
];

const ROLE: Record<Offer['role'], string> = { makes: 'Produzido aqui', needs: 'Em falta aqui', normal: '' };

const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
/** Acima de mil moedas os centavos somem, para os preços altos caberem na coluna. */
const coins = (n: number) => (n >= 1000 ? Math.round(n).toLocaleString('pt-BR') : n.toLocaleString('pt-BR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }));
const weight = (n: number) => (n < 1 ? `${num(n * 1000)} g` : `${num(n)} kg`);

/** O que interessa saber de cada produto antes de negociar. */
function facts(p: Product): [label: string, value: string][] {
  if (p.category === 'equipamentos') {
    const item = itemById(p.id)!;
    const stats = Object.entries(item.stats ?? {}).map(([label, value]): [string, string] => [label, typeof value === 'number' ? num(value) : value]);
    return [['Tipo de item', ITEM_KINDS[item.kind]], ['Peso de cada', weight(p.weight)], ...stats.filter(([label]) => label !== 'Tipo')];
  }
  if (p.category !== 'transportes') return [['Peso de cada', weight(p.weight)]];
  const t = TRANSPORTS[p.transport];
  if (t.kind === 'cart') return [['Leva até', `${num(t.load)} kg`]];
  if (t.kind === 'herd') return [['Feno por dia', `${num(t.hay)} kg`], ['Água por dia', `${num(t.water)} L`]];
  const load: [string, string] = ['Carrega', `${num(t.load)} kg`];
  if (t.kind === 'vehicle') return [load, ['Combustível em 100 km', `${num(t.fuel)} L`]];
  return [load, ['Feno por dia', `${num(t.hay)} kg`], ['Água por dia', `${num(t.water)} L`]];
}
const isCart = (p: Product) => p.category === 'transportes' && TRANSPORTS[p.transport].kind === 'cart';

/** Um lado da negociação: quanto, o total e o botão. */
function Deal({ label, max, total, onDeal, why }: { label: string; max: number; total: (n: number) => number; onDeal: (n: number) => void; why: string }) {
  const [chosen, setChosen] = useState(1);
  const n = Math.min(chosen, max);
  if (max < 1) return <p className="equip-muted market-none">{why}</p>;
  return (
    <div className="market-deal">
      {max > 1 && (
        <div className="market-amount">
          <input type="range" aria-label={`Quanto ${label.toLowerCase()}`} min={1} max={max} value={n} onChange={(e) => setChosen(Number(e.target.value))} />
          <input
            type="number"
            aria-label={`Quantidade para ${label.toLowerCase()}`}
            min={1}
            max={max}
            value={n}
            onChange={(e) => setChosen(Math.min(max, Math.max(1, Math.floor(Number(e.target.value)) || 1)))}
          />
        </div>
      )}
      <HudButton
        title={label}
        onClick={() => {
          onDeal(n);
          setChosen(1);
        }}
      >
        {`${label} ${num(n)} por ${coins(total(n))}`}
      </HudButton>
    </div>
  );
}

/** Tela cheia de uma loja: filtros e dinheiro à esquerda, os produtos no centro e a negociação à direita. */
export function MarketScreen({ session, market, shop, placeName, onClose }: Props) {
  const [category, setCategory] = useState<ProductCategory | 'tudo'>('tudo');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const all = market.offers(shop, (p) => session.holding(p));
  const categories = CATEGORIES.filter((c) => c.id === 'tudo' || all.some((o) => o.product.category === c.id));
  const filter = categories.some((c) => c.id === category) ? category : 'tudo';
  const shown = all.filter((o) => filter === 'tudo' || o.product.category === filter);
  const selected = shown.find((o) => o.product.id === selectedId);
  const { money } = session.state;
  const { weight: load, limit } = session.cargo;

  return (
    <div className="hud-plate equip-screen cargo-screen market-screen" role="dialog" aria-label={SHOP_LABELS[shop]}>
      <div className="equip-top">
        <div className="hud-title game-menu-title">{SHOP_LABELS[shop]} de {placeName}</div>
        <HudButton title="Fechar (Esc)" onClick={onClose}>
          Fechar
        </HudButton>
      </div>

      <section className="equip-panel cargo-side" aria-label="Dinheiro e categorias">
        <div className="camp-row">
          <span>Dinheiro</span>
          <strong className="num">{coins(money)}</strong>
        </div>
        <div>
          <div>Carga</div>
          <div className={`cargo-total${load > limit ? ' short' : ''}`}>
            {num(load)} de {num(limit)} kg
          </div>
        </div>
        {all.some((o) => o.product.category === 'transportes') && (
          <div className="camp-row">
            <span>Transportes</span>
            <span className="num">
              {transportCount(session.transports)} de {MAX_TRANSPORTS}
            </span>
          </div>
        )}
        {/* Com uma categoria só, não há o que filtrar. */}
        {categories.length > 2 && (
          <>
            <h3>Mostrar</h3>
            <div className="cargo-categories">
              {categories.map((c) => (
                <button key={c.id} className={`equip-item${c.id === filter ? ' on' : ''}`} aria-pressed={c.id === filter} onClick={() => setCategory(c.id)}>
                  {c.label}
                </button>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="equip-panel cargo-list" aria-label="Produtos">
        <div className="market-row market-head">
          <span>Produto</span>
          <span>Aqui</span>
          <span>Você</span>
          <span>Compra</span>
          <span>Venda</span>
        </div>
        <div className="equip-scroll market-rows">
          {shown.map((o) => {
            const { product: p } = o;
            return (
              <button key={p.id} className={`equip-item market-row${p.id === selectedId ? ' on' : ''}`} aria-pressed={p.id === selectedId} onClick={() => setSelectedId(p.id)}>
                <span>{p.name}</span>
                <span>{num(o.stock)}</span>
                <span>{num(session.holding(p))}</span>
                <span className={o.role === 'makes' ? 'market-cheap' : ''}>{o.stock > 0 ? coins(market.buyTotal(o, 1)) : '–'}</span>
                <span className={o.role === 'needs' ? 'market-dear' : ''}>{coins(market.sellTotal(o, 1))}</span>
              </button>
            );
          })}
        </div>
        {!shown.length && <p className="equip-muted">Nada aqui.</p>}
      </section>

      <section className="equip-panel cargo-details" aria-label="Negociação">
        {selected ? (
          <>
            <strong className="cargo-name">{selected.product.name}</strong>
            {ROLE[selected.role] && <span className={selected.role === 'makes' ? 'market-cheap' : 'market-dear'}>{ROLE[selected.role]}</span>}
            <div className="cargo-facts">
              {facts(selected.product).map(([label, value]) => (
                <div className="camp-row" key={label}>
                  <span>{label}</span>
                  <span className="num">{value}</span>
                </div>
              ))}
              <div className="camp-row">
                <span>Você tem</span>
                <span className="num">{num(session.holding(selected.product))}</span>
              </div>
            </div>
            {selected.product.category === 'transportes' && TRANSPORTS[selected.product.transport].kind === 'herd' && (
              <p className="equip-muted market-none">Animal de criação: não carrega nada e não conta no limite de transportes.</p>
            )}
            {selected.product.category === 'transportes' && isCart(selected.product) && (
              <p className="equip-muted market-none">Multiplica por {num(cartFactor(selected.product.transport))} o que um animal carrega, até o limite dela. Cada carroça precisa de um animal.</p>
            )}
            {/* A chave zera a quantidade escolhida ao trocar de produto. */}
            <Deal
              key={`c-${selected.product.id}`}
              label="Comprar"
              max={Math.min(session.room(selected.product), market.affordable(selected, money))}
              total={(n) => market.buyTotal(selected, n)}
              onDeal={(n) => session.trade(selected.product.id, n)}
              why={
                selected.stock < 1
                  ? 'Não está à venda aqui.'
                  : session.room(selected.product) > 0
                    ? 'Falta dinheiro para comprar.'
                    : isCart(selected.product)
                      ? 'Falta um animal sem carroça para puxar.'
                      : `A caravana já tem ${MAX_TRANSPORTS} transportes.`
              }
            />
            <Deal
              key={`v-${selected.product.id}`}
              label="Vender"
              max={session.sellable(selected.product)}
              total={(n) => market.sellTotal(selected, n)}
              onDeal={(n) => session.trade(selected.product.id, -n)}
              why={session.holding(selected.product) > 0 ? 'Está puxando uma carroça: venda a carroça antes.' : 'Você não tem para vender.'}
            />
            <small className="equip-muted">O preço sobe a cada compra e cai a cada venda. Volta ao normal com os dias.</small>
          </>
        ) : (
          <p className="equip-muted">Clique num produto para comprar ou vender.</p>
        )}
      </section>
    </div>
  );
}
