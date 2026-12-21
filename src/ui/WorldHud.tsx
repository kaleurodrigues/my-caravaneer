import { Fragment, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { gameEvents, type WorldHover, type WorldZoom } from '../game/events';
import { SPEEDS, formatClock, formatDuration, type WorldSession } from '../game/world/session';
import { FACTION_COLORS, REGIONS, SETTLEMENT_LABELS } from '../game/world/worldMap';
import { HUD_PATH } from './hudAssets';
import type { SupplyKey } from '../game/world/supplies';

interface Props {
  session: WorldSession;
  onExit: () => void;
}

const CAMP_HOURS = 8;
const TOAST_MS = 4500;
/** Quanto tempo segurar o espaço para começar a esperar, em ms. */
const SPACE_HOLD_MS = 350;

const HUD = HUD_PATH;

function Icon({ name, label }: { name: string; label?: string }) {
  return <img className="hud-icon" src={`${HUD}${name}.png`} alt={label ?? ''} aria-hidden={label ? undefined : true} />;
}

/** Botão de chapa de metal; `pressed` deixa afundado (opção escolhida). */
function HudButton(props: {
  onClick: () => void;
  icon?: string;
  title: string;
  pressed?: boolean;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <button
      className={`hud-button${props.pressed ? ' pressed' : ''}${props.className ? ` ${props.className}` : ''}`}
      onClick={props.onClick}
      title={props.title}
      aria-label={props.children ? undefined : props.title}
      aria-pressed={props.pressed}
    >
      {props.icon && <Icon name={props.icon} />}
      {props.children && <span>{props.children}</span>}
    </button>
  );
}

/**
 * Menu do jogo, aberto pela engrenagem ou pela tecla Esc. O tempo fica pausado enquanto
 * ele está aberto e volta como estava ao fechar.
 */
function GameMenu({ onResume, onSave, onExit }: { onResume: () => void; onSave: () => void; onExit: () => void }) {
  return (
    <div className="game-menu-backdrop" onClick={onResume}>
      <div className="hud-plate game-menu" role="dialog" aria-label="Menu do jogo" onClick={(e) => e.stopPropagation()}>
        <div className="hud-title game-menu-title">Jogo pausado</div>
        <div className="menu-buttons">
          <button className="menu-button" onClick={onResume} autoFocus>
            Voltar ao jogo
          </button>
          <button className="menu-button" onClick={onSave}>
            Salvar jogo
          </button>
          <button className="menu-button" disabled title="Em breve">
            Opções
          </button>
          <button className="menu-button" onClick={onExit}>
            Menu principal
          </button>
        </div>
        <small className="game-menu-hint">Esc volta ao jogo · o jogo é salvo ao sair</small>
      </div>
    </div>
  );
}

/**
 * Barra de zoom, discreta: um trilho fino com um ponto por nível e um cursor que desliza
 * junto com a animação do zoom. O trecho que não dá para afastar fica apagado.
 */
function ZoomBar({ zoom }: { zoom: WorldZoom }) {
  // De cima (mais perto) para baixo (mais afastado).
  const top = (t: number) => `${(1 - t) * 100}%`;
  return (
    <div className="hud-zoom" role="group" aria-label="Zoom do mapa">
      <HudButton title="Aproximar" onClick={() => gameEvents.emit('world-zoom-to', { step: 1 })}>
        +
      </HudButton>
      <div className="zoom-track">
        <div className="zoom-groove" />
        <div className="zoom-off" style={{ top: top(zoom.minT), bottom: 0 }} />
        {zoom.levels.map((t, i) => (
          <button
            key={i}
            className={`zoom-notch${t < zoom.minT - 1e-6 ? ' off' : ''}${i === zoom.level ? ' on' : ''}`}
            style={{ top: top(t) }}
            title={`Zoom ${i + 1}`}
            aria-label={`Zoom nível ${i + 1}`}
            disabled={t < zoom.minT - 1e-6}
            onClick={() => gameEvents.emit('world-zoom-to', { level: i })}
          />
        ))}
        <div className="zoom-knob" style={{ top: top(zoom.t) }} />
      </div>
      <HudButton title="Afastar" onClick={() => gameEvents.emit('world-zoom-to', { step: -1 })}>
        −
      </HudButton>
    </div>
  );
}

const kg = (n: number) => `${Math.ceil(n)} kg`;
const litros = (n: number) => `${Math.ceil(n)} L`;

/** Recursos do painel: ícone, nome e unidade. */
const RESOURCES: { key: SupplyKey; icon: string; name: string; fmt: (n: number) => string }[] = [
  { key: 'water', icon: 'agua', name: 'Água', fmt: litros },
  { key: 'food', icon: 'comida', name: 'Comida', fmt: kg },
  { key: 'hay', icon: 'feno', name: 'Feno', fmt: kg },
  { key: 'medicine', icon: 'remedio', name: 'Remédios', fmt: (n) => `${Math.floor(n)}` },
  { key: 'fuel', icon: 'combustivel', name: 'Combustível', fmt: litros },
  { key: 'electricity', icon: 'eletricidade', name: 'Eletricidade', fmt: (n) => `${Math.floor(n)} kWh` },
];
const CONSUMED_ROWS = RESOURCES.filter((r) => ['water', 'food', 'hay'].includes(r.key));
const km = (n: number) => `${Math.round(n).toLocaleString('pt-BR')} km`;

/**
 * Planejador de viagem: lista os trechos marcados no mapa com distância e tempo, a chegada
 * e quanto de comida e água a viagem gasta perto do que a caravana tem.
 */
function PlannerPanel({ session }: { session: WorldSession }) {
  const plan = session.planSummary;
  const short = (need: number, have: number) => (need > have ? ' short' : '');
  return (
    <div className="hud-plate hud-planner" role="region" aria-label="Planejador de viagem">
      <div className="hud-title">Planejador de viagem</div>
      {plan.legs.length === 0 ? (
        <div className="planner-hint">Clique no mapa para marcar as paradas.</div>
      ) : (
        <>
          <div className="planner-grid planner-legs">
            {plan.legs.map((leg, i) => (
              <div className="planner-row" key={i}>
                <span className="planner-num">{i + 1}</span>
                <span className="planner-stop">{leg.place ?? `Parada ${i + 1}`}</span>
                <span className="num">{km(leg.km)}</span>
                <span className="num">{formatDuration(leg.hours)}</span>
              </div>
            ))}
            <div className="planner-row planner-total">
              <span />
              <span>Total</span>
              <span className="num">{km(plan.km)}</span>
              <span className="num">{formatDuration(plan.hours)}</span>
            </div>
          </div>
          <div className="planner-arrival">
            Chegada <strong>dia {plan.arrivalDay}, {formatClock(plan.arrivalHour)}</strong>
          </div>
          <div className="hud-divider" />
          <div className="planner-supplies">
            <span />
            <span className="planner-head">Precisa</span>
            <span className="planner-head">Tem</span>
            {CONSUMED_ROWS.map((r) => {
              const cls = `num${short(plan.need[r.key], plan.have[r.key])}`;
              return (
                <Fragment key={r.key}>
                  <span className="supply-name">
                    <Icon name={r.icon} />
                    {r.name}
                  </span>
                  <span className={cls}>{r.fmt(plan.need[r.key])}</span>
                  <span className={cls}>{r.fmt(plan.have[r.key])}</span>
                </Fragment>
              );
            })}
          </div>
        </>
      )}
      <div className="planner-buttons">
        <HudButton title="Partir seguindo o plano" onClick={() => session.startPlan()}>
          Partir
        </HudButton>
        <HudButton title="Desfazer a última parada" onClick={() => session.undoStop()}>
          Desfazer
        </HudButton>
        <HudButton title="Apagar todas as paradas" onClick={() => session.clearPlan()}>
          Limpar
        </HudButton>
      </div>
    </div>
  );
}

/** HUD do mapa-múndi: placas de metal nos cantos, com relógio, controles e informações. */
export function WorldHud({ session, onExit }: Props) {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [hover, setHover] = useState<WorldHover | null>(null);
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);
  const [zoom, setZoom] = useState<WorldZoom | null>(null);
  const [political, setPolitical] = useState(false);
  /** HUD escondido: só o mapa, o botão de olho e os avisos ficam. */
  const [hidden, setHidden] = useState(false);
  /** Menu do jogo aberto; guarda se o tempo já estava pausado antes de abrir. */
  const [menu, setMenu] = useState<{ wasPaused: boolean } | null>(null);
  const openMenu = () => {
    // Lido antes de pausar: o React só roda a função do setMenu depois.
    const wasPaused = session.paused;
    setMenu((m) => m ?? { wasPaused });
    session.setPaused(true);
  };
  const closeMenu = () => {
    if (menu && !menu.wasPaused) session.setPaused(false);
    setMenu(null);
  };
  // A cena começa sempre com a visão política desligada; o HUD também.
  useEffect(() => () => gameEvents.emit('world-political', false), []);
  useEffect(() => {
    const off = gameEvents.on('world-zoom', setZoom);
    gameEvents.emit('world-zoom-ask');
    return off;
  }, []);

  useEffect(() => session.subscribe(rerender), [session]);
  useEffect(() => gameEvents.on('world-hover', setHover), []);
  // A visão política é ligada pelo botão ou pela tecla V; a cena do mapa segue este estado.
  useEffect(() => gameEvents.emit('world-political', political), [political]);
  // Teclas: 1 a 4 escolhem a velocidade, H esconde o HUD. Espaço: um toque pausa e retoma;
  // segurado, com a caravana parada, faz o tempo correr (esperar) até a tecla ser solta.
  // As teclas leem o estado do menu por aqui, sem recriar os ouvintes a cada mudança.
  const menuKeys = useRef({ open: false, openMenu, closeMenu });
  menuKeys.current = { open: menu !== null, openMenu, closeMenu };
  useEffect(() => {
    let holdTimer: number | undefined;
    let holdWaiting = false;
    let spaceDown = false;
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest('input, select, textarea');
      if (e.ctrlKey || e.altKey || e.metaKey || typing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        const m = menuKeys.current;
        return m.open ? m.closeMenu() : m.openMenu();
      }
      // Com o menu aberto, as outras teclas do jogo ficam paradas.
      if (menuKeys.current.open) return;
      if (e.key === ' ') {
        e.preventDefault();
        if (e.repeat || spaceDown) return;
        spaceDown = true;
        holdTimer = window.setTimeout(() => {
          holdTimer = undefined;
          if (session.activity.kind !== 'idle') return;
          holdWaiting = true;
          session.setPaused(false);
          session.toggleWait();
        }, SPACE_HOLD_MS);
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'h') return setHidden((h) => !h);
      // Atalhos da barra de controles (as letras aparecem nas dicas dos botões).
      if (key === 'e' && session.activity.kind !== 'travel') return session.toggleWait();
      if (key === 'a' && session.activity.kind === 'idle') return session.wait(CAMP_HOURS, 'Acampando');
      if (key === 's' && session.activity.kind !== 'idle') return session.stop();
      if (key === 'p') return session.setPlanning(!session.planning);
      if (key === 'v') return setPolitical((p) => !p);
      if (key === 'c') return gameEvents.emit('world-center');
      if (e.key === '+' || e.key === '=') return gameEvents.emit('world-zoom-to', { step: 1 });
      if (e.key === '-' || e.key === '_') return gameEvents.emit('world-zoom-to', { step: -1 });
      const n = Number(e.key);
      if (SPEEDS.includes(n as (typeof SPEEDS)[number])) session.setSpeed(n);
    };
    // O navegador aperta o botão em foco quando o espaço é solto (o último clicado, como
    // "Esperar"); o espaço é só pausar, então isso é bloqueado.
    const onKeyUp = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest('input, select, textarea');
      if (e.key !== ' ' || typing || !spaceDown) return;
      e.preventDefault();
      spaceDown = false;
      if (holdTimer !== undefined) {
        // Foi só um toque: pausa ou retoma.
        window.clearTimeout(holdTimer);
        holdTimer = undefined;
        session.setPaused(!session.paused);
      } else if (holdWaiting) {
        holdWaiting = false;
        if (session.waiting) session.stop();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.clearTimeout(holdTimer);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [session]);
  useEffect(
    () =>
      session.onMessage((text) => {
        const id = Date.now() + Math.random();
        setToasts((t) => [...t.slice(-2), { id, text }]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), TOAST_MS);
      }),
    [session],
  );

  const { state, world, activity } = session;
  const city = session.cityHere;
  // Esperar sem prazo não conta como ocupado: o botão de esperar fica afundado e serve para parar.
  const busy = activity.kind !== 'idle' && !session.waiting;

  const sky = session.sky;
  const visionText = sky.visionKm >= 1 ? `${sky.visionKm.toFixed(1).replace('.', ',').replace(',0', '')} km` : `${Math.round((sky.visionKm * 1000) / 10) * 10} m`;
  let status: string;
  if (activity.kind === 'travel') status = `Viajando · chegada em ${formatDuration(session.remainingHours)}`;
  else if (session.waiting) status = 'Esperando · o tempo corre';
  else if (activity.kind === 'wait') status = `${activity.label} · ${formatDuration(activity.remaining)}`;
  else status = city ? `Em ${city.name}` : 'Parado no deserto';

  return (
    <div className={`hud${hidden ? ' hud-hidden' : ''}`}>

      <div className="hud-plate hud-clock">
        <div className="clock-head">
          {state.player?.name && <span className="hud-title">{state.player.name}</span>}
          <span className="clock-time">
            <Icon name="relogio" label="Hora" />
            <span className="num">
              Dia {state.day} · {formatClock(world.hour)}
            </span>
            {sky.sun >= 0.5 ? (
              <img
                className="hud-icon hud-moon"
                src={`${HUD}sol.png`}
                alt="Dia"
                title={`Dia · visão de ${visionText} · ${sky.phaseName}`}
              />
            ) : (
              <img
                className="hud-icon hud-moon"
                src={`${HUD}lua-${sky.phase}.png`}
                alt={sky.phaseName}
                title={`${sky.phaseName} · visão de ${visionText}`}
              />
            )}
          </span>
        </div>
        <div className="resources">
          <span className="resource r-money" title="Dinheiro">
            <Icon name="moeda" label="Dinheiro" />
            <span className="num">{state.money}</span>
          </span>
          {RESOURCES.map((r) => (
            <span
              key={r.key}
              className={`resource r-${r.key}${CONSUMED_ROWS.includes(r) && session.supplies[r.key] <= 0 ? ' short' : ''}`}
              title={r.name}
            >
              <Icon name={r.icon} label={r.name} />
              <span className="num">{r.fmt(session.supplies[r.key])}</span>
            </span>
          ))}
        </div>
      </div>

      <HudButton className="hud-menu" icon="engrenagem" title="Menu (Esc)" onClick={openMenu} />
      <HudButton
        className="hud-eye"
        icon="olho"
        title={hidden ? 'Mostrar o HUD (H)' : 'Esconder o HUD (H)'}
        pressed={hidden}
        onClick={() => setHidden(!hidden)}
      />

      <div className="hud-plate hud-controls">
        {/* Velocidade: uma barra só, dividida em pausa e 1x a 4x. */}
        <div className="speed-bar" role="group" aria-label="Velocidade do tempo">
          <button
            className={`speed-seg${session.paused ? ' on' : ''}`}
            title="Pausar (espaço)"
            aria-label="Pausar (espaço)"
            aria-pressed={session.paused}
            onClick={() => session.setPaused(!session.paused)}
          >
            <Icon name="pausa" />
          </button>
          {SPEEDS.map((n) => (
            <button
              key={n}
              className={`speed-seg${!session.paused && session.speed === n ? ' on' : ''}`}
              title={`Velocidade ${n}x (tecla ${n})`}
              aria-label={`Velocidade ${n}x (tecla ${n})`}
              aria-pressed={!session.paused && session.speed === n}
              onClick={() => session.setSpeed(n)}
            >
              {n}x
            </button>
          ))}
        </div>
        <span className="hud-divider" />
        <div className="hud-actions">
          {busy ? (
            <HudButton className="small" icon="parar" title="Parar a caravana (S)" onClick={() => session.stop()} />
          ) : (
            <>
              <HudButton
                className="small"
                icon="ampulheta"
                title={session.waiting ? 'Parar de esperar (E)' : 'Esperar: o tempo corre com a caravana parada (E)'}
                pressed={session.waiting}
                onClick={() => session.toggleWait()}
              />
              <HudButton className="small" icon="tenda" title="Acampar 8 horas (A)" onClick={() => session.wait(CAMP_HOURS, 'Acampando')} />
            </>
          )}
          <HudButton
            className="small"
            icon="bussola"
            title="Planejador de viagem: clique no mapa para marcar paradas (P)"
            pressed={session.planning}
            onClick={() => session.setPlanning(!session.planning)}
          />
          <HudButton
            className="small"
            icon="bandeira"
            title="Visão política: territórios das facções (V)"
            pressed={political}
            onClick={() => setPolitical(!political)}
          />
          <HudButton className="small" icon="mira" title="Centralizar na caravana (C)" onClick={() => gameEvents.emit('world-center')} />
        </div>
      </div>

      {zoom && <ZoomBar zoom={zoom} />}
      {menu && (
        <GameMenu
          onResume={closeMenu}
          onSave={() => {
            session.save();
            session.say('Jogo salvo.');
            closeMenu();
          }}
          onExit={onExit}
        />
      )}
      {session.planning && <PlannerPanel session={session} />}

      {political && (
        <div className="hud-plate hud-legend" role="region" aria-label="Facções">
          <div className="hud-title">Facções</div>
          {REGIONS.map((r) => (
            <div key={r.id} className="legend-row">
              <span className="legend-swatch" style={{ background: `#${FACTION_COLORS[r.faction].toString(16).padStart(6, '0')}` }} />
              {r.name}
            </div>
          ))}
        </div>
      )}

      <div className="hud-plate hud-region">
        <div className="hud-title">{REGIONS[session.regionHere].name}</div>
        {/* Onde a caravana está e o que está fazendo. */}
        <div className={`hud-status${session.paused ? ' paused' : ''}`} title={status}>
          {session.paused ? `Pausado · ${status}` : status}
        </div>
        {city && activity.kind !== 'travel' && (
          <div className="hud-kind">{SETTLEMENT_LABELS[session.settlementType(city)]}</div>
        )}
        {hover && (
          <div className="hud-hover">
            {hover.city ?? (hover.explored ? 'Areia' : 'Desconhecido')}
            {hover.kind && <div className="hud-kind">{hover.kind}</div>}
            {/* A facção só aparece quando é outra que a do título. */}
            {hover.region !== REGIONS[session.regionHere].name && <div className="hud-kind">{hover.region}</div>}
          </div>
        )}
      </div>

      <div className="world-toasts">
        {toasts.map((t) => (
          <div key={t.id} className="hud-plate world-toast" role="status">
            <span>{t.text}</span>
            <button
              type="button"
              className="toast-close"
              aria-label="Fechar aviso"
              title="Fechar"
              onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
