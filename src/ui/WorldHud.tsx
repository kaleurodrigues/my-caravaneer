import { useEffect, useReducer, useState } from 'react';
import { gameEvents, type WorldHover } from '../game/events';
import { formatClock, formatDuration, type WorldSession } from '../game/world/session';
import { ROAD_SPEED, TERRAINS } from '../game/world/terrain';
import { REGIONS } from '../game/world/worldMap';

interface Props {
  session: WorldSession;
  onExit: () => void;
}

const WAIT_HOURS = 1;
const CAMP_HOURS = 8;
const TOAST_MS = 4500;

/** Escuridão da noite sobre o mapa, de 0 (dia) a 0.5 (madrugada). */
export function nightAlpha(hour: number): number {
  // Dia claro das 7h às 17h; escurece até as 21h e clareia a partir das 4h.
  if (hour >= 7 && hour <= 17) return 0;
  if (hour > 17 && hour < 21) return ((hour - 17) / 4) * 0.5;
  if (hour >= 4 && hour < 7) return ((7 - hour) / 3) * 0.5;
  return 0.5;
}

function speedLabel(speed: number): string {
  if (speed === 0) return 'intransitável';
  return `${Math.round(speed * 100)}% da velocidade`;
}

/** Barra do mapa-múndi: relógio, situação da caravana e comandos. */
export function WorldHud({ session, onExit }: Props) {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [hover, setHover] = useState<WorldHover | null>(null);
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);

  useEffect(() => session.subscribe(rerender), [session]);
  useEffect(() => gameEvents.on('world-hover', setHover), []);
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
  const here = TERRAINS[session.terrainHere];

  let status: string;
  if (activity.kind === 'travel') status = `Viajando · chegada em ${formatDuration(session.remainingHours)}`;
  else if (activity.kind === 'wait') status = `${activity.label} · ${formatDuration(activity.remaining)}`;
  else status = city ? `Em ${city.name}` : 'Parado no deserto';

  return (
    <>
      <div className="world-night" style={{ opacity: nightAlpha(world.hour) }} />
      <div className="world-hud">
        <span className="world-hud-info">
          {state.player?.name ? `${state.player.name} · ` : ''}Dia {state.day}, {formatClock(world.hour)} ·{' '}
          {state.money} moedas
        </span>
        <span className="world-hud-status">{status}</span>
        <span className="world-hud-actions">
          {busy ? (
            <button className="menu-button small" onClick={() => session.stop()}>
              Parar
            </button>
          ) : (
            <>
              <button className="menu-button small" onClick={() => session.wait(WAIT_HOURS, 'Esperando')}>
                Esperar 1 h
              </button>
              <button className="menu-button small" onClick={() => session.wait(CAMP_HOURS, 'Acampando')}>
                Acampar 8 h
              </button>
            </>
          )}
          <button className="menu-button small" onClick={() => gameEvents.emit('world-center')}>
            Centralizar
          </button>
          <button className="menu-button small" onClick={onExit}>
            Menu principal
          </button>
        </span>
      </div>

      <div className="world-panel">
        <div>
          <strong>{REGIONS[session.regionHere].name}</strong>
        </div>
        <div>
          Aqui: {session.onRoad ? 'Estrada' : here.name} ({speedLabel(session.onRoad ? ROAD_SPEED : here.speed)})
        </div>
        {hover && (
          <div className="world-panel-hover">
            Cursor: {hover.city ? `${hover.city} · ` : ''}
            {hover.terrain}
            {hover.explored && ` (${speedLabel(hover.speed)})`}
            <br />
            {hover.region}
            {hover.locked && ' · região fechada'}
          </div>
        )}
      </div>

      <div className="world-toasts">
        {toasts.map((t) => (
          <div key={t.id} className="world-toast">
            {t.text}
          </div>
        ))}
      </div>
    </>
  );
}
