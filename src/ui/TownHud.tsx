import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { gameEvents } from '../game/events';
import { productById } from '../game/items/products';
import type { TownPlaceId } from '../game/town/layout';
import { FACTION_TRADE, FORBIDDEN } from '../game/world/market';
import { formatClock, type WorldSession } from '../game/world/session';
import { REGIONS, SETTLEMENT_LABELS, type Settlement } from '../game/world/worldMap';
import { HudButton } from './hudParts';
import { MarketScreen } from './MarketScreen';

interface Props {
  session: WorldSession;
  /** Abre o acampamento, com a gestão da caravana. */
  onCamp: () => void;
  /** Volta ao mapa-múndi. */
  onLeave: () => void;
}

type Panel = Exclude<TownPlaceId, 'mercado'> | 'estatisticas' | 'contratar' | 'industrias';

const PANEL_TITLES: Record<Panel, string> = {
  estatisticas: 'Estatísticas',
  contratar: 'Contratar pessoal',
  industrias: 'Indústrias',
  clinica: 'Clínica',
  escola: 'Escola',
};
const PENDING: Partial<Record<Panel, string>> = {
  contratar: 'A contratação de membros ainda vai ser feita.',
  industrias: 'As indústrias ainda vão ser feitas.',
  clinica: 'A clínica ainda vai ser feita.',
  escola: 'A escola ainda vai ser feita.',
};

const num = (n: number, digits = 1) => n.toLocaleString('pt-BR', { maximumFractionDigits: digits });
const names = (ids: string[]) => ids.map((id) => productById(id)!.name.replace(/ \(.*\)/, '')).join(', ');

function Statistics({ session, place }: { session: WorldSession; place: Settlement }) {
  const { makes, needs } = FACTION_TRADE[place.faction];
  const banned = FORBIDDEN[place.faction];
  const Row = ({ label, children }: { label: string; children: ReactNode }) => (
    <div className="town-fact">
      <strong>{label}</strong>
      <span>{children}</span>
    </div>
  );
  return (
    <>
      <Row label="Tipo">{SETTLEMENT_LABELS[session.settlementType(place)]}</Row>
      <Row label="Facção">{REGIONS[place.region].name}</Row>
      <Row label="Vende barato">{names(makes)}</Row>
      <Row label="Paga bem por">{names(needs)}</Row>
      {banned && <Row label="Proibido">{names(banned)}</Row>}
    </>
  );
}

/** Interface de uma localidade: o menu à direita, a situação da caravana embaixo e a tela aberta. */
export function TownHud({ session, onCamp, onLeave }: Props) {
  const [open, setOpen] = useState<'mercado' | Panel | null>(null);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useEffect(() => gameEvents.on('town-open', setOpen), []);
  useEffect(() => session.subscribe(rerender), [session]);

  // Esc fecha a tela aberta ou, sem nenhuma, parte para o mapa.
  const keys = useRef({ open, onLeave });
  keys.current = { open, onLeave };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.repeat) return;
      if (keys.current.open) setOpen(null);
      else keys.current.onLeave();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const { cityHere: place, market, cargo, state } = session;
  if (!place) return null;
  const panel = open && open !== 'mercado' ? open : null;
  return (
    <div className="hud">
      <div className="hud-plate town-name">
        <div className="hud-title">{place.name}</div>
        <div className="hud-kind">{SETTLEMENT_LABELS[session.settlementType(place)]}</div>
      </div>
      <nav className="hud-plate town-menu" aria-label="Opções da localidade">
        <HudButton title="Comprar e vender" onClick={() => setOpen('mercado')}>
          Mercado
        </HudButton>
        {(['estatisticas', 'contratar', 'industrias'] as const).map((id) => (
          <HudButton key={id} title={PANEL_TITLES[id]} onClick={() => setOpen(id)}>
            {PANEL_TITLES[id]}
          </HudButton>
        ))}
        <HudButton title="Membros, equipamento e carga" onClick={onCamp}>
          Caravana
        </HudButton>
        <HudButton title="Voltar ao mapa (Esc)" onClick={onLeave}>
          Partir
        </HudButton>
      </nav>
      <div className="hud-plate town-status">
        <span className={cargo.weight > cargo.limit ? 'short' : ''}>
          Carga: {num(cargo.weight)} de {num(cargo.limit)} kg
        </span>
        <span>Dinheiro: {num(state.money, 2)}</span>
        <span>
          Dia {state.day} · {formatClock(session.world.hour)}
        </span>
      </div>
      {open === 'mercado' && market && <MarketScreen session={session} market={market} placeName={place.name} onClose={() => setOpen(null)} />}
      {panel && (
        <div className="game-menu-backdrop" onClick={() => setOpen(null)}>
          <div className="hud-plate camp-panel" role="dialog" aria-label={PANEL_TITLES[panel]} onClick={(e) => e.stopPropagation()}>
            <div className="hud-title game-menu-title">{PANEL_TITLES[panel]}</div>
            <div className="camp-content">
              {panel === 'estatisticas' ? <Statistics session={session} place={place} /> : <p className="camp-pending">{PENDING[panel]}</p>}
            </div>
            <HudButton title="Fechar (Esc)" onClick={() => setOpen(null)}>
              Fechar
            </HudButton>
          </div>
        </div>
      )}
    </div>
  );
}
