import { useEffect, useReducer, useState, type ReactNode } from 'react';
import { gameEvents, type WorldHover, type WorldZoom } from '../game/events';
import { SPEEDS, formatClock, formatDuration, type WorldSession } from '../game/world/session';
import { REGIONS } from '../game/world/worldMap';
import { HUD_PATH } from './hudAssets';

interface Props {
  session: WorldSession;
  onExit: () => void;
}

const WAIT_HOURS = 1;
const CAMP_HOURS = 8;
const TOAST_MS = 4500;

const HUD = HUD_PATH;

/** Escuridão da noite sobre o mapa, de 0 (dia) a 0.5 (madrugada). */
export function nightAlpha(hour: number): number {
  // Dia claro das 7h às 17h; escurece até as 21h e clareia a partir das 4h.
  if (hour >= 7 && hour <= 17) return 0;
  if (hour > 17 && hour < 21) return ((hour - 17) / 4) * 0.5;
  if (hour >= 4 && hour < 7) return ((7 - hour) / 3) * 0.5;
  return 0.5;
}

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
 * Barra de zoom: um trilho de metal com um marco por nível e um cursor de chapa que desliza
 * junto com a animação do zoom. O trecho que não dá para afastar fica apagado.
 */
function ZoomBar({ zoom }: { zoom: WorldZoom }) {
  // De cima (mais perto) para baixo (mais afastado).
  const top = (t: number) => `${(1 - t) * 100}%`;
  return (
    <div className="hud-plate hud-zoom" role="group" aria-label="Zoom do mapa">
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

/** HUD do mapa-múndi: placas de metal nos cantos, com relógio, controles e informações. */
export function WorldHud({ session, onExit }: Props) {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [hover, setHover] = useState<WorldHover | null>(null);
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);
  const [zoom, setZoom] = useState<WorldZoom | null>(null);
  useEffect(() => {
    const off = gameEvents.on('world-zoom', setZoom);
    gameEvents.emit('world-zoom-ask');
    return off;
  }, []);

  useEffect(() => session.subscribe(rerender), [session]);
  useEffect(() => gameEvents.on('world-hover', setHover), []);
  // Teclas: 1 a 4 escolhem a velocidade, espaço pausa e retoma.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest('input, select, textarea');
      if (e.ctrlKey || e.altKey || e.metaKey || typing) return;
      if (e.key === ' ') {
        e.preventDefault();
        session.setPaused(!session.paused);
        return;
      }
      if (e.key === '+' || e.key === '=') return gameEvents.emit('world-zoom-to', { step: 1 });
      if (e.key === '-' || e.key === '_') return gameEvents.emit('world-zoom-to', { step: -1 });
      const n = Number(e.key);
      if (SPEEDS.includes(n as (typeof SPEEDS)[number])) session.setSpeed(n);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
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
  const busy = activity.kind !== 'idle';

  let status: string;
  if (activity.kind === 'travel') status = `Viajando · chegada em ${formatDuration(session.remainingHours)}`;
  else if (activity.kind === 'wait') status = `${activity.label} · ${formatDuration(activity.remaining)}`;
  else status = city ? `Em ${city.name}` : 'Parado no deserto';

  return (
    <div className="hud">
      <div className="world-night" style={{ opacity: nightAlpha(world.hour) }} />

      <div className="hud-plate hud-clock">
        {state.player?.name && <div className="hud-name">{state.player.name}</div>}
        <div className="hud-row">
          <Icon name="relogio" label="Hora" />
          <span>
            Dia {state.day} · {formatClock(world.hour)}
          </span>
          <Icon name="moeda" label="Moedas" />
          <span>{state.money}</span>
        </div>
      </div>

      <HudButton className="hud-menu" icon="engrenagem" title="Menu principal (o jogo é salvo)" onClick={onExit} />

      <div className="hud-plate hud-controls">
        <div className={`hud-status${session.paused ? ' paused' : ''}`}>
          {session.paused ? `Pausado · ${status}` : status}
        </div>
        <div className="hud-speed" role="group" aria-label="Velocidade do tempo">
          <HudButton
            icon="pausa"
            title="Pausar (espaço)"
            pressed={session.paused}
            onClick={() => session.setPaused(!session.paused)}
          />
          {SPEEDS.map((n) => (
            <HudButton
              key={n}
              title={`Velocidade ${n}x (tecla ${n})`}
              pressed={!session.paused && session.speed === n}
              onClick={() => session.setSpeed(n)}
            >
              {n}x
            </HudButton>
          ))}
        </div>
        <div className="hud-actions">
          {busy ? (
            <HudButton icon="parar" title="Parar a caravana" onClick={() => session.stop()}>
              Parar
            </HudButton>
          ) : (
            <>
              <HudButton icon="ampulheta" title="Esperar 1 hora" onClick={() => session.wait(WAIT_HOURS, 'Esperando')}>
                1 h
              </HudButton>
              <HudButton icon="tenda" title="Acampar 8 horas" onClick={() => session.wait(CAMP_HOURS, 'Acampando')}>
                8 h
              </HudButton>
            </>
          )}
          <HudButton icon="bussola" title="Centralizar na caravana" onClick={() => gameEvents.emit('world-center')} />
        </div>
      </div>

      {zoom && <ZoomBar zoom={zoom} />}

      <div className="hud-plate hud-region">
        <div className="hud-name">{REGIONS[session.regionHere].name}</div>
        {hover && (
          <div className="hud-hover">
            {hover.city ?? (hover.explored ? 'Areia' : 'Desconhecido')}
            <br />
            {hover.region}
            {hover.locked && ' · região fechada'}
          </div>
        )}
      </div>

      <div className="world-toasts">
        {toasts.map((t) => (
          <div key={t.id} className="hud-plate world-toast">
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
