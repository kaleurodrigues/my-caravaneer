import { useState } from 'react';
import gameInfo from '../data/game.json';
import type { Appearance } from '../game/characters/appearance';
import { createNewGameState, type SaveManager } from '../save/saveManager';
import { CharacterCreator } from './CharacterCreator';
import { ConfirmDialog } from './ConfirmDialog';
import { CreditsPanel } from './CreditsPanel';
import { OptionsPanel } from './OptionsPanel';

type Panel = 'main' | 'options' | 'credits' | 'confirm-new' | 'creator';

interface Props {
  saves: SaveManager;
  onStart: () => void;
}

export function MainMenu({ saves, onStart }: Props) {
  const [panel, setPanel] = useState<Panel>('main');
  const hasSave = saves.hasSave();

  const startNewGame = (appearance: Appearance) => {
    saves.save(createNewGameState(appearance));
    onStart();
  };

  const handleNewGame = () => setPanel(hasSave ? 'confirm-new' : 'creator');

  return (
    <div className="main-menu">
      {panel !== 'creator' && (
        <header className="title-block">
          <h1 className="game-title">{gameInfo.title}</h1>
          <p className="game-subtitle">{gameInfo.subtitle}</p>
        </header>
      )}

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
      {panel === 'creator' && <CharacterCreator onConfirm={startNewGame} onCancel={() => setPanel('main')} />}
      {panel === 'confirm-new' && (
        <ConfirmDialog
          message="Já existe um jogo salvo. Começar um novo vai apagar o progresso atual."
          confirmLabel="Começar novo jogo"
          onConfirm={() => setPanel('creator')}
          onCancel={() => setPanel('main')}
        />
      )}

      <footer className="version">v{gameInfo.version}</footer>
    </div>
  );
}
