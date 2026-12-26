import { useEffect, useReducer, useState } from 'react';
import { gameEvents } from '../game/events';
import type { WorldSession } from '../game/world/session';
import { SETTLEMENT_LABELS, SETTLEMENT_TYPES, type SettlementType } from '../game/world/worldMap';

/**
 * Atalhos de desenvolvimento no mapa-múndi. Só é montado com import.meta.env.DEV,
 * então não entra na versão publicada. Abre e fecha com a tecla F2.
 */
export function DevPanel({ session, onBattle }: { session: WorldSession; onBattle: () => void }) {
  const [open, setOpen] = useState(false);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useEffect(() => session.subscribe(rerender), [session]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Desliga o modo teletransporte ao fechar o painel, para não ficar ligado sem querer.
  useEffect(() => {
    if (!open) session.devTeleport = false;
  }, [open, session]);

  if (!open) {
    return (
      <button className="dev-toggle" onClick={() => setOpen(true)} title="Atalhos de desenvolvimento (F2)">
        Dev
      </button>
    );
  }

  const teleportTo = (id: string) => {
    const city = session.map.settlements.find((c) => c.id === id);
    if (!city) return;
    session.teleport(city.x, city.y);
    gameEvents.emit('world-center');
  };

  const here = session.cityHere;

  return (
    <div className="dev-panel">
      <div className="dev-panel-title">
        <strong>Desenvolvimento</strong>
        <button className="dev-close" onClick={() => setOpen(false)} aria-label="Fechar">
          ×
        </button>
      </div>
      <label>
        <input
          type="checkbox"
          checked={session.devTeleport}
          onChange={(e) => {
            session.devTeleport = e.target.checked;
            rerender();
          }}
        />{' '}
        Clique teletransporta
      </label>
      <select value="" onChange={(e) => teleportTo(e.target.value)}>
        <option value="">Ir para cidade…</option>
        {[...session.map.settlements].sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {here && (
        <label>
          {here.name}:{' '}
          <select
            value={session.settlementType(here)}
            onChange={(e) => session.setSettlementType(here.id, e.target.value as SettlementType)}
          >
            {SETTLEMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {SETTLEMENT_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
      )}
      <button className="menu-button small" onClick={() => session.revealAll()}>
        Revelar o mapa
      </button>
      <button className="menu-button small" onClick={onBattle}>
        Campo de batalha
      </button>
      <small>F2 abre e fecha</small>
    </div>
  );
}
