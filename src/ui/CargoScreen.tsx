import { useState } from 'react';
import { SUPPLY_WEIGHT, membersLoad, supplyUnits, type StockKey } from '../game/items/cargo';
import { FOODS, FOOD_IDS } from '../game/items/foods';
import { GOODS, GOOD_IDS } from '../game/items/goods';
import { EQUIP_SLOTS, ITEM_KINDS, cargoList, wearable } from '../game/items/items';
import { isSmallArt, productArt } from './productArt';
import { TRANSPORTS, TRANSPORT_IDS, cartGain, countKind } from '../game/items/transports';
import type { WorldSession } from '../game/world/session';
import { HUD_PATH } from './hudAssets';
import { HudButton, RESOURCES, slowText } from './hudParts';

interface Props {
  session: WorldSession;
  onClose: () => void;
}

const CATEGORIES = [
  { id: 'tudo', label: 'Tudo' },
  { id: 'alimentos', label: 'Alimentos' },
  { id: 'suprimentos', label: 'Suprimentos' },
  { id: 'comercio', label: 'Comércio' },
  { id: 'equipamentos', label: 'Equipamentos' },
] as const;
type CategoryId = (typeof CATEGORIES)[number]['id'];

/** Uma linha do inventário, seja suprimento ou item. */
interface Entry {
  id: string;
  category: Exclude<CategoryId, 'tudo'>;
  name: string;
  icon?: string;
  amount: number;
  /** Quantidade com a unidade, como "12 L", "3 fardos" ou "2". */
  fmt: (n: number) => string;
  /** Peso de uma unidade, em kg. */
  weight: number;
  /** Se é contado por peça, e não por litro: mostra o peso de cada uma. */
  eachWeight: boolean;
  description?: string;
  /** Linhas a mais nos detalhes, como as calorias de um alimento. */
  facts?: [label: string, value: string][];
  discard: (n: number) => void;
}

const kg = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg`;

/** Peso de peças: abaixo de 1 kg, em gramas. */
const pieceKg = (n: number) => (n < 1 ? `${Math.round(n * 1000)} g` : kg(n));

const SUPPLY_TEXT: Record<StockKey, string> = {
  water: 'Para as pessoas e os animais.',
  hay: 'Alimenta os animais.',
  medicine: 'Para tratar doenças e ferimentos.',
  fuel: 'Move os veículos.',
  electricity: 'Alimenta os aparelhos.',
};

/** Suprimentos contados por peça: singular e plural. */
const UNIT_NAME: Partial<Record<StockKey, [string, string]>> = { hay: ['fardo', 'fardos'] };

/** Tudo que está na carga agora; o que acabou não aparece. */
function entries(session: WorldSession): Entry[] {
  const foods = FOOD_IDS.filter((id) => (session.foods[id] ?? 0) > 0).map((id): Entry => {
    const { name, kcal, moisture, taste, unit } = FOODS[id];
    // Ovos são contados inteiros; o resto, até o décimo de unidade.
    const step = unit < 1 ? 1 : 10;
    return {
      id,
      category: 'alimentos',
      name,
      icon: productArt(id)!,
      amount: Math.ceil((session.foods[id]! / unit) * step - 1e-9) / step,
      fmt: (n) => n.toLocaleString('pt-BR'),
      eachWeight: true,
      weight: unit,
      facts: [
        ['Calorias em 100 g', (kcal / 10).toLocaleString('pt-BR')],
        ['Porcentagem de água', `${Math.round(moisture * 100)}%`],
        ['Sabor', taste > 0 ? `+${taste}` : `${taste}`],
      ],
      discard: (n) => session.discardFood(id, n),
    };
  });
  const stocks = RESOURCES.flatMap((r) => (r.key === 'food' ? [] : [{ ...r, key: r.key }]));
  const supplies = stocks.filter((r) => session.supplies[r.key] > 0).map((r): Entry => {
    const count = UNIT_NAME[r.key];
    return {
      id: r.key,
      category: 'suprimentos',
      name: r.name,
      icon: r.key === 'electricity' ? `${HUD_PATH}${r.icon}.png` : productArt(r.key)!,
      amount: supplyUnits(r.key, session.supplies[r.key]),
      fmt: count ? (n) => `${n} ${n === 1 ? count[0] : count[1]}` : r.fmt,
      eachWeight: !!count,
      weight: SUPPLY_WEIGHT[r.key],
      description: SUPPLY_TEXT[r.key],
      discard: (n) => session.discardSupply(r.key, n),
    };
  });
  const goods = GOOD_IDS.filter((id) => (session.goods[id] ?? 0) > 0).map((id): Entry => ({
    id,
    category: 'comercio',
    name: GOODS[id].name,
    icon: productArt(id)!,
    amount: session.goods[id]!,
    fmt: (n) => `${n}`,
    weight: GOODS[id].weight,
    eachWeight: true,
    description: 'Mercadoria para vender.',
    discard: (n) => session.discardGood(id, n),
  }));
  const items = cargoList(session.items).map(({ item, count }): Entry => ({
    id: item.id,
    category: 'equipamentos',
    name: item.name,
    icon: productArt(item.id),
    amount: count,
    fmt: (n) => `${n}`,
    weight: item.weight,
    eachWeight: true,
    description: [
      `${ITEM_KINDS[item.kind]}. ${item.description}`,
      ...Object.entries(item.stats ?? {}).map(([label, value]) => `${label}: ${typeof value === 'number' ? value.toLocaleString('pt-BR') : value}.`),
      wearable(item) ? `Vai no campo ${EQUIP_SLOTS.find((s) => s.id === item.slot)!.label}.` : item.slot ? 'Ainda não pode ser equipado.' : '',
    ]
      .filter(Boolean)
      .join(' '),
    discard: (n) => session.discardItem(item.id, n),
  }));
  return [...foods, ...supplies, ...goods, ...items];
}

/** Desenho da peça; arma ou armadura ainda sem arte fica com o quadro vazio. */
function EntryIcon({ entry }: { entry: Entry }) {
  const small = entry.id === 'electricity' || isSmallArt(entry.id);
  return entry.icon ? <img className={`item-icon${small ? '' : ' full'}`} src={entry.icon} alt="" /> : null;
}

/** Detalhes do que está marcado, com o descarte em dois passos: escolher quanto e confirmar. */
function Details({ entry }: { entry: Entry }) {
  const max = Math.ceil(entry.amount);
  const [chosen, setChosen] = useState(1);
  const [confirming, setConfirming] = useState(false);
  const count = Math.min(chosen, max);
  // O último pedaço pode ser menos que uma unidade.
  const discarded = entry.fmt(Math.min(count, entry.amount));
  return (
    <>
      <span className="item-box big">
        <EntryIcon entry={entry} />
      </span>
      <strong className="cargo-name">{entry.name}</strong>
      {entry.description && <p className="cargo-text">{entry.description}</p>}
      <div className="cargo-facts">
        <div className="camp-row">
          <span>Quantidade</span>
          <span className="num">{entry.fmt(entry.amount)}</span>
        </div>
        {entry.eachWeight && (
          <div className="camp-row">
            <span>Peso de cada</span>
            <span className="num">{pieceKg(entry.weight)}</span>
          </div>
        )}
        <div className="camp-row">
          <span>Peso total</span>
          <span className="num">{pieceKg(entry.amount * entry.weight)}</span>
        </div>
      </div>
      {entry.facts && (
        <div className="cargo-facts">
          {entry.facts.map(([label, value]) => (
            <div className="camp-row" key={label}>
              <span>{label}</span>
              <span className="num">{value}</span>
            </div>
          ))}
        </div>
      )}
      <div className="cargo-discard">
        {max > 1 && (
          <input
            type="range"
            aria-label={`Quanto descartar de ${entry.name}`}
            aria-valuetext={discarded}
            min={1}
            max={max}
            value={count}
            onChange={(e) => {
              setChosen(Number(e.target.value));
              setConfirming(false);
            }}
          />
        )}
        {confirming ? (
          <>
            <span>Jogar fora {discarded}? Não dá para recuperar.</span>
            <div className="points-actions">
              <HudButton title="Não jogar nada fora" onClick={() => setConfirming(false)}>
                Cancelar
              </HudButton>
              <HudButton
                title="Jogar fora de vez"
                onClick={() => {
                  setConfirming(false);
                  setChosen(1);
                  entry.discard(count);
                }}
              >
                Confirmar
              </HudButton>
            </div>
          </>
        ) : (
          <HudButton title="Jogar fora para aliviar o peso" onClick={() => setConfirming(true)}>
            Descartar {discarded}
          </HudButton>
        )}
      </div>
    </>
  );
}

/** Tela cheia da carga: categorias e capacidade à esquerda, o inventário no centro e os detalhes à direita. */
export function CargoScreen({ session, onClose }: Props) {
  const [category, setCategory] = useState<CategoryId>('tudo');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const all = entries(session);
  const shown = all.filter((e) => category === 'tudo' || e.category === category);
  const selected = shown.find((e) => e.id === selectedId);
  const { weight, limit } = session.cargo;
  const over = weight - limit;
  const carts = countKind(session.transports, 'cart');

  return (
    <div className="hud-plate equip-screen cargo-screen" role="dialog" aria-label="Cargas">
      <div className="equip-top">
        <div className="hud-title game-menu-title">Cargas</div>
        <HudButton title="Fechar (Esc)" onClick={onClose}>
          Fechar
        </HudButton>
      </div>

      <section className="equip-panel cargo-side" aria-label="Peso e categorias">
        <h3>Peso</h3>
        <div className="stat-block">
          <div>
            <div className={`cargo-total${over > 0 ? ' short' : ''}`}>
              {kg(weight)} de {kg(limit)}
            </div>
            <div className="equip-bar">
              <div className={over > 0 ? 'fill-saude' : 'fill-moral'} style={{ width: `${limit > 0 ? Math.min(100, (weight / limit) * 100) : 100}%` }} />
            </div>
            {over > 0 && <div className="short">{kg(over)} acima do limite. {slowText(session.loadPace)}.</div>}
          </div>
          <div>
            {TRANSPORT_IDS.filter((id) => TRANSPORTS[id].kind !== 'cart' && TRANSPORTS[id].kind !== 'herd' && session.transports[id]).map((id) => {
              const n = session.transports[id]!;
              const { plural, load, kind } = TRANSPORTS[id];
              const stopped = kind === 'vehicle' && session.supplies.fuel <= 0;
              return (
                <div className={`camp-row${stopped ? ' short' : ''}`} key={id} title={stopped ? 'Sem combustível, não ajuda a carregar' : `${kg(load)} cada`}>
                  <span>
                    {plural} ({n})
                  </span>
                  <span className="num">{kg(stopped ? 0 : n * load)}</span>
                </div>
              );
            })}
            {carts > 0 && (
              <div className="camp-row" title="O que as carroças somam à carga dos animais">
                <span>Carroças ({carts})</span>
                <span className="num">+{kg(cartGain(session.transports))}</span>
              </div>
            )}
            <div className="camp-row" title="O que sobra da carga pessoal depois do que cada um veste">
              <span>Pessoas ({session.crew})</span>
              <span className="num">{kg(membersLoad(session.members))}</span>
            </div>
            {!Object.values(session.transports).some((n) => n > 0) && <div className="equip-muted">Nenhum transporte</div>}
          </div>
        </div>
        <h3>Mostrar</h3>
        <div className="cargo-categories">
          {CATEGORIES.map((c) => (
            <button key={c.id} className={`equip-item${c.id === category ? ' on' : ''}`} aria-pressed={c.id === category} onClick={() => setCategory(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      </section>

      <section className="equip-panel cargo-list" aria-label="Inventário">
        <div className="equip-scroll equip-grid">
          {shown.map((e) => (
            <button
              key={e.id}
              className={`equip-item${e.id === selectedId ? ' on' : ''}`}
              aria-label={`${e.name}: ${e.fmt(e.amount)}`}
              aria-pressed={e.id === selectedId}
              onClick={() => setSelectedId(e.id)}
            >
              <span className="item-box big">
                <EntryIcon entry={e} />
              </span>
              <span>{e.name}</span>
              <strong>{e.category === 'suprimentos' ? e.fmt(e.amount) : `x${e.fmt(e.amount)}`}</strong>
            </button>
          ))}
        </div>
        {!shown.length && <p className="equip-muted">Nada aqui.</p>}
      </section>

      <section className="equip-panel cargo-details" aria-label="Detalhes">
        {selected ? <Details key={selected.id} entry={selected} /> : <span className="equip-muted">Clique num item para ver os detalhes.</span>}
      </section>
    </div>
  );
}
