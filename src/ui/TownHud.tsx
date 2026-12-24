import { useEffect, useReducer, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { gameEvents } from '../game/events';
import { productById } from '../game/items/products';
import { FORBIDDEN, tradeOf } from '../game/world/market';
import { PLACE_LABELS, SERVICE_LABELS, isShop, type ServiceId, type TownPlaceId } from '../game/world/shops';
import { formatDate } from '../game/world/calendar';
import { formatClock, type WorldSession } from '../game/world/session';
import { REGIONS, SETTLEMENT_LABELS, type Settlement } from '../game/world/worldMap';
import { HUD_PATH } from './hudAssets';
import { MarketScreen } from './MarketScreen';
import { ZoomBar } from './ZoomBar';

interface Props {
  session: WorldSession;
  /** Abre o acampamento, com a gestão da caravana. */
  onCamp: () => void;
  /** Volta ao mapa-múndi. */
  onLeave: () => void;
}

type Panel = ServiceId | 'estatisticas' | 'contratar' | 'industrias';

const PANEL_TITLES: Record<Panel, string> = {
  estatisticas: 'Estatísticas',
  contratar: 'Contratar pessoal',
  industrias: 'Indústrias',
  ...SERVICE_LABELS,
};
const PENDING: Partial<Record<Panel, string>> = {
  contratar: 'A contratação de membros ainda vai ser feita.',
  industrias: 'As indústrias ainda vão ser feitas.',
  clinica: 'A clínica ainda vai ser feita.',
  veterinaria: 'A clínica veterinária ainda vai ser feita.',
  oficina: 'A oficina mecânica ainda vai ser feita.',
  escola: 'A escola ainda vai ser feita.',
};

const MENU_PATH = `${import.meta.env.BASE_URL}sprites/menu-cidade/`;
const art = (name: string) => `url("${MENU_PATH}${name}.png")`;

/** Ícone de uma cor só, pintado com a cor do texto. */
function MenuIcon({ name }: { name: string }) {
  return <i className="town-icon" style={{ '--icone': art(`icone-${name}`) } as CSSProperties} aria-hidden />;
}

/** Um dado da placa de baixo: ícone, nome e valor. */
function Fact({ icon, label, over, children }: { icon: string; label: string; over?: boolean; children: ReactNode }) {
  return (
    <div className={over ? 'short' : undefined}>
      <img src={icon} alt="" />
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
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
  const { makes, needs, uses, wants } = tradeOf(place.faction, session.settlementType(place), place.id);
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
      <Row label="Lojas e serviços">{(session.market?.places ?? []).map((id) => PLACE_LABELS[id]).join(', ')}</Row>
      <Row label="Vende barato">{names(makes)}</Row>
      <Row label="Paga bem por">{names([...needs, ...uses])}</Row>
      {wants.length > 0 && <Row label="Também procura">{names(wants)}</Row>}
      {banned && <Row label="Proibido">{names(banned)}</Row>}
    </>
  );
}

/** Interface de uma localidade: à direita o menu e, debaixo dele, a placa com a situação da caravana e a tela aberta. */
export function TownHud({ session, onCamp, onLeave }: Props) {
  const [open, setOpen] = useState<TownPlaceId | Panel | null>(null);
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
  const panel = open && !isShop(open) ? open : null;
  const theme = Object.fromEntries(['moldura', 'fundo', 'faixa'].map((p) => [`--${p}`, art(`${place.faction}-${p}`)])) as CSSProperties;
  return (
    <div className={`hud town-hud town-${place.faction}`} style={theme}>
      <ZoomBar />
      <div className="town-side">
        <nav className="town-card town-menu" aria-label="Opções da localidade">
          <header className="town-head stat-block">
            <img src={`${MENU_PATH}${place.faction}-emblema.png`} alt="" />
            <h1 className="town-name">{place.name}</h1>
            <p>
              {SETTLEMENT_LABELS[session.settlementType(place)]} · {REGIONS[place.region].name}
            </p>
          </header>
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
        <dl className="town-card town-status">
          <Fact icon={`${MENU_PATH}carga.png`} label="Carga" over={cargo.weight > cargo.limit}>
            {num(cargo.weight)} <small>/ {num(cargo.limit)} kg</small>
            <i className="town-load">
              <i style={{ width: `${Math.min(100, (cargo.weight / cargo.limit) * 100)}%` }} />
            </i>
          </Fact>
          <Fact icon={`${HUD_PATH}barra-dinheiro.png`} label="Dinheiro">
            {num(state.money, state.money < 10000 ? 2 : 0)}
          </Fact>
          <Fact icon={`${HUD_PATH}barra-relogio.png`} label={formatDate(state.day)}>
            {formatClock(session.world.hour)}
          </Fact>
        </dl>
      </div>
      {open && isShop(open) && market && <MarketScreen key={open} session={session} market={market} shop={open} placeName={place.name} onClose={() => setOpen(null)} />}
      {panel && (
        <div className="game-menu-backdrop" onClick={() => setOpen(null)}>
          <div className="town-card town-panel" role="dialog" aria-label={PANEL_TITLES[panel]} onClick={(e) => e.stopPropagation()}>
            <h2>{PANEL_TITLES[panel]}</h2>
            <div className="stat-block">{panel === 'estatisticas' ? <Statistics session={session} place={place} /> : <p>{PENDING[panel]}</p>}</div>
            <button className="town-item town-close" title="Fechar (Esc)" onClick={() => setOpen(null)}>
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
