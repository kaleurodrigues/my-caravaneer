import { useEffect, useReducer, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { gameEvents } from '../game/events';
import { productById } from '../game/items/products';
import type { TownPlaceId } from '../game/town/layout';
import { FACTION_TRADE, FORBIDDEN } from '../game/world/market';
import { formatClock, type WorldSession } from '../game/world/session';
import { REGIONS, SETTLEMENT_LABELS, type Settlement } from '../game/world/worldMap';
import { Icon } from './hudParts';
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

const MENU_PATH = `${import.meta.env.BASE_URL}sprites/menu-cidade/`;
const art = (name: string) => `url("${MENU_PATH}${name}.png")`;

/** Ícone de uma cor só, pintado com a cor do texto. */
function MenuIcon({ name }: { name: string }) {
  return <i className="town-icon" style={{ '--icone': art(`icone-${name}`) } as CSSProperties} aria-hidden />;
}

function MenuItem({ icon, title, className = '', onClick, children }: { icon: string; title: string; className?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button className={`town-item ${className}`} title={title} onClick={onClick}>
      <MenuIcon name={icon} />
      <span>{children}</span>
    </button>
  );
}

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
  const theme = Object.fromEntries(['moldura', 'fundo', 'faixa'].map((p) => [`--${p}`, art(`${place.faction}-${p}`)])) as CSSProperties;
  return (
    <div className={`hud town-hud town-${place.faction}`} style={theme}>
      <nav className="town-card town-menu" aria-label="Opções da localidade">
        <header className="town-head">
          <img src={`${MENU_PATH}${place.faction}-emblema.png`} alt="" />
          <h1 className="town-name">{place.name}</h1>
          <p>
            {SETTLEMENT_LABELS[session.settlementType(place)]} · {REGIONS[place.region].name}
          </p>
        </header>
        <MenuItem icon="mercado" title="Comprar e vender" onClick={() => setOpen('mercado')}>
          Mercado
        </MenuItem>
        {(['estatisticas', 'contratar', 'industrias'] as const).map((id) => (
          <MenuItem key={id} icon={id} title={PANEL_TITLES[id]} onClick={() => setOpen(id)}>
            {PANEL_TITLES[id]}
          </MenuItem>
        ))}
        <MenuItem icon="caravana" title="Membros, equipamento e carga" onClick={onCamp}>
          Caravana
        </MenuItem>
        <MenuItem icon="partir" className="town-leave" title="Voltar ao mapa (Esc)" onClick={onLeave}>
          Partir
        </MenuItem>
      </nav>
      <div className="town-status">
        <span className={cargo.weight > cargo.limit ? 'short' : ''} title="Carga da caravana">
          <MenuIcon name="carga" />
          {num(cargo.weight)} de {num(cargo.limit)} kg
        </span>
        <span title="Dinheiro">
          <Icon name="moeda" />
          {num(state.money, 2)}
        </span>
        <span title="Data">
          <Icon name="relogio" />
          Dia {state.day} · {formatClock(session.world.hour)}
        </span>
      </div>
      {open === 'mercado' && market && <MarketScreen session={session} market={market} placeName={place.name} onClose={() => setOpen(null)} />}
      {panel && (
        <div className="game-menu-backdrop" onClick={() => setOpen(null)}>
          <div className="town-card town-panel" role="dialog" aria-label={PANEL_TITLES[panel]} onClick={(e) => e.stopPropagation()}>
            <h2>{PANEL_TITLES[panel]}</h2>
            {panel === 'estatisticas' ? <Statistics session={session} place={place} /> : <p>{PENDING[panel]}</p>}
            <button className="town-item town-close" title="Fechar (Esc)" onClick={() => setOpen(null)}>
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
