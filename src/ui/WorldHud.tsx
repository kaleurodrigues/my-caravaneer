import type { SaveManager } from '../save/saveManager';

interface Props {
  saves: SaveManager;
  onExit: () => void;
}

/** Barra provisória do mapa-múndi, só para mostrar o save carregado e voltar ao menu. */
export function WorldHud({ saves, onExit }: Props) {
  const state = saves.load()?.state;
  return (
    <div className="world-hud">
      {state && (
        <span>
          Dia {state.day} · {state.money} moedas
        </span>
      )}
      <button className="menu-button small" onClick={onExit}>
        Menu principal
      </button>
    </div>
  );
}
