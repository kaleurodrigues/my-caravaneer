import { useEffect, useReducer } from 'react';
import type { WorldSession } from '../game/world/session';
import { formatDate } from '../game/world/calendar';
import { settlementById } from '../game/world/worldMap';
import type { GameState } from '../save/saveManager';

interface Props {
  session: WorldSession;
  /** Pontos de volta, do mais recente para o mais antigo. */
  checkpoints: () => GameState[];
  onRestore: (index: number) => void;
  onExit: () => void;
}

/** Fim de jogo: aparece por cima de tudo quando o jogador morre, com os pontos para onde dá para voltar. */
export function GameOver({ session, checkpoints, onRestore, onExit }: Props) {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useEffect(() => session.subscribe(rerender), [session]);
  if (!session.dead) return null;
  const { state } = session;
  return (
    <div className="hud">
      <div className="game-menu-backdrop game-over">
        <div className="hud-plate game-menu" role="dialog" aria-label="Fim de jogo">
          <div className="hud-title game-menu-title">Fim de jogo</div>
          <p>
            {state.player!.name} morreu de {state.death ?? 'fome'} em {formatDate(state.day)}.
          </p>
          <div className="menu-buttons">
            {checkpoints().map((c, i) => (
              <button key={i} className="menu-button" onClick={() => onRestore(i)}>
                Voltar a {formatDate(c.day)}, {settlementById(c.location)?.name ?? 'início'}
              </button>
            ))}
            <button className="menu-button" onClick={onExit}>
              Menu principal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
