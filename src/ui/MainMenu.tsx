import { useState } from 'react';
import gameInfo from '../data/game.json';
import { createNewGameState, type SaveManager } from '../save/saveManager';
import { ConfirmDialog } from './ConfirmDialog';
import { CreditsPanel } from './CreditsPanel';
import { OptionsPanel } from './OptionsPanel';

type Panel = 'main' | 'options' | 'credits' | 'confirm-new';

interface Props {
  saves: SaveManager;
  onStart: () => void;
}

export function MainMenu({ saves, onStart }: Props) {
  const [panel, setPanel] = useState<Panel>('main');
  const hasSave = saves.hasSave();

  const startNewGame = () => {
    saves.save(createNewGameState());
    onStart();
  };

  const handleNewGame = () => (hasSave ? setPanel('confirm-new') : startNewGame());

  return (
    <div className="main-menu">
      <header className="title-block">
        <h1 className="game-title">{gameInfo.title}</h1>
        <p className="game-subtitle">{gameInfo.subtitle}</p>
      </header>

      {panel === 'main' && (
        <nav className="menu-buttons" aria-label="Menu principal">
          <button className="menu-button" onClick={handleNewGame} autoFocus>
            Novo jogo
          </button>
          <button className="menu-button" onClick={onStart} disabled={!hasSave}>
            Continuar
          </button>
          <button className="menu-button" onClick={() => setPanel('options')}>
            Opções
          </button>
          <button className="menu-button" onClick={() => setPanel('credits')}>
            Créditos
          </button>
        </nav>
      )}

      {panel === 'options' && <OptionsPanel onClose={() => setPanel('main')} />}
      {panel === 'credits' && <CreditsPanel onClose={() => setPanel('main')} />}
      {panel === 'confirm-new' && (
        <ConfirmDialog
          message="Já existe um jogo salvo. Começar um novo vai apagar o progresso atual."
          confirmLabel="Começar novo jogo"
          onConfirm={startNewGame}
          onCancel={() => setPanel('main')}
        />
      )}

      <footer className="version">v{gameInfo.version}</footer>
    </div>
  );
}
