import type { SaveManager } from '../save/saveManager';

interface Props {
  saves: SaveManager;
  saveId: string;
  onExit: () => void;
}

/** Barra provisória do mapa-múndi, só para mostrar o save carregado e voltar ao menu. */
export function WorldHud({ saves, saveId, onExit }: Props) {
  const state = saves.load(saveId)?.state;
  return (
    <div className="world-hud">
      {state && (
        <span>
          {state.player?.name ? `${state.player.name} · ` : ''}Dia {state.day} · {state.money} moedas
        </span>
      )}
      <button className="menu-button small" onClick={onExit}>
        Menu principal
      </button>
    </div>
  );
}
