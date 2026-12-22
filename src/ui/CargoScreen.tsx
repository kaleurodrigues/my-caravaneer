import { useState } from 'react';
import { SUPPLY_WEIGHT, TRANSPORTS, membersLoad, type TransportId } from '../game/items/cargo';
import { EQUIP_SLOTS, cargoList } from '../game/items/items';
import type { WorldSession } from '../game/world/session';
import { FOOD_KCAL, PERSON_KCAL } from '../game/world/supplies';
import { HUD_PATH } from './hudAssets';
import { HudButton, RESOURCES } from './hudParts';

interface Props {
  session: WorldSession;
  onClose: () => void;
}

const CATEGORIES = [
  { id: 'tudo', label: 'Tudo' },
  { id: 'suprimentos', label: 'Suprimentos' },
  { id: 'equipamentos', label: 'Equipamentos' },
] as const;
type CategoryId = (typeof CATEGORIES)[number]['id'];

/** Uma linha do inventário, seja suprimento ou item. */
interface Entry {
  id: string;
  category: Exclude<CategoryId, 'tudo'>;
  name: string;
  icon: string;
  amount: number;
  /** Quantidade com a unidade, como "30 kg" ou "2". */
  fmt: (n: number) => string;
  weight: number;
  description: string;
  discard: (n: number) => void;
}

const kg = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg`;

const SUPPLY_TEXT: Record<string, string> = {
  water: 'Para as pessoas e os animais.',
  food: `Ração seca, com ${FOOD_KCAL.toLocaleString('pt-BR')} calorias por kg. Cada pessoa gasta ${PERSON_KCAL.toLocaleString('pt-BR')} por dia.`,
  hay: 'Alimenta os animais.',
  medicine: 'Para tratar doenças e ferimentos.',
  fuel: 'Move os veículos.',
  electricity: 'Alimenta os aparelhos.',
};

/** Tudo que está na carga agora; o que acabou não aparece. */
function entries(session: WorldSession): Entry[] {
  const use = session.dailyUse;
  const supplies = RESOURCES.filter((r) => session.supplies[r.key] > 0).map((r): Entry => {
    const amount = session.supplies[r.key];
    const days = use[r.key] > 0 ? Math.floor(amount / use[r.key]) : null;
    const lasts = days === null ? '' : days < 1 ? ' Dura menos de 1 dia.' : ` Dura ${days} ${days === 1 ? 'dia' : 'dias'}.`;
    return {
      id: r.key,
      category: 'suprimentos',
      name: r.name,
      icon: `${HUD_PATH}${r.icon}.png`,
      amount,
      fmt: r.fmt,
      weight: SUPPLY_WEIGHT[r.key],
      description: SUPPLY_TEXT[r.key] + lasts,
      discard: (n) => session.discardSupply(r.key, n),
    };
  });
  const items = cargoList(session.items).map(({ item, count }): Entry => ({
    id: item.id,
    category: 'equipamentos',
    name: item.name,
    icon: `${import.meta.env.BASE_URL}sprites/itens/${item.id}.png`,
    amount: count,
    fmt: (n) => `${n}`,
    weight: item.weight,
    description: `${item.description} Vai no campo ${EQUIP_SLOTS.find((s) => s.id === item.slot)!.label}.`,
    discard: (n) => session.discardItem(item.id, n),
  }));
  return [...supplies, ...items];
}

/** Detalhes do que está marcado, com o descarte em dois passos: escolher quanto e confirmar. */
function Details({ entry }: { entry: Entry }) {
  const max = Math.ceil(entry.amount);
  const [chosen, setChosen] = useState(1);
  const [confirming, setConfirming] = useState(false);
  const count = Math.min(chosen, max);
  return (
    <>
      <span className="item-box big">
        <img className="item-icon" src={entry.icon} alt="" />
      </span>
      <strong className="cargo-name">{entry.name}</strong>
      <p className="cargo-text">{entry.description}</p>
      <div className="cargo-facts">
        <div className="camp-row">
          <span>Quantidade</span>
          <span className="num">{entry.fmt(entry.amount)}</span>
        </div>
        {entry.category === 'equipamentos' && (
          <div className="camp-row">
            <span>Peso de cada</span>
            <span className="num">{kg(entry.weight)}</span>
          </div>
        )}
        <div className="camp-row">
          <span>Peso total</span>
          <span className="num">{kg(entry.amount * entry.weight)}</span>
        </div>
      </div>
      <div className="cargo-discard">
        {max > 1 && (
          <input
            type="range"
            aria-label={`Quanto descartar de ${entry.name}`}
            aria-valuetext={entry.fmt(count)}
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
            <span>Jogar fora {entry.fmt(count)}? Não dá para recuperar.</span>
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
            Descartar {entry.fmt(count)}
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
        <div>
          <div className={`cargo-total${over > 0 ? ' short' : ''}`}>
            {kg(weight)} de {kg(limit)}
          </div>
          <div className="equip-bar">
            <div className={over > 0 ? 'fill-saude' : 'fill-moral'} style={{ width: `${limit > 0 ? Math.min(100, (weight / limit) * 100) : 100}%` }} />
          </div>
          {over > 0 && <div className="short">{kg(over)} acima do limite</div>}
        </div>
        <div>
          {(Object.entries(session.transports) as [TransportId, number][]).filter(([, n]) => n > 0).map(([id, n]) => (
            <div className="camp-row" key={id} title={`${kg(TRANSPORTS[id].load)} cada`}>
              <span>
                {TRANSPORTS[id].label} ({n})
              </span>
              <span className="num">{kg(n * TRANSPORTS[id].load)}</span>
            </div>
          ))}
          <div className="camp-row" title="O que sobra da carga pessoal depois do que cada um veste">
            <span>Pessoas ({session.crew})</span>
            <span className="num">{kg(membersLoad(session.members))}</span>
          </div>
          {!Object.values(session.transports).some((n) => n > 0) && <div className="equip-muted">Nenhum transporte</div>}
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
                <img className="item-icon" src={e.icon} alt="" />
              </span>
              <span>{e.name}</span>
              <strong>{e.category === 'equipamentos' ? `x${e.amount}` : e.fmt(e.amount)}</strong>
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
