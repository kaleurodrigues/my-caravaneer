import { useEffect, useReducer, useRef, useState } from 'react';
import { gameEvents } from '../game/events';
import type { TownPlaceId } from '../game/town/layout';
import type { WorldSession } from '../game/world/session';
import { SETTLEMENT_LABELS } from '../game/world/worldMap';
import { HudButton } from './hudParts';
import { MarketScreen } from './MarketScreen';

interface Props {
  session: WorldSession;
  /** Volta ao mapa-múndi. */
  onLeave: () => void;
}

/** Interface de dentro de uma localidade: a saída e a tela do lugar aberto. */
export function TownHud({ session, onLeave }: Props) {
  const [open, setOpen] = useState<TownPlaceId | null>(null);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useEffect(() => gameEvents.on('town-open', setOpen), []);
  useEffect(() => session.subscribe(rerender), [session]);

  // Esc fecha o lugar aberto ou, sem nenhum, sai para o mapa.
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

  const { cityHere: place, market } = session;
  if (!place) return null;
  return (
    <div className="hud">
      <div className="hud-plate camp-title">
        <div>
          <div className="hud-title">{place.name}</div>
          <div className="hud-kind">{SETTLEMENT_LABELS[session.settlementType(place)]}</div>
        </div>
        <HudButton title="Voltar ao mapa (Esc)" onClick={onLeave}>
          Voltar ao mapa
        </HudButton>
      </div>
      {open === 'mercado' && market && <MarketScreen session={session} market={market} placeName={place.name} onClose={() => setOpen(null)} />}
    </div>
  );
}
