import { useEffect, useState, type CSSProperties } from 'react';
import gameInfo from '../data/game.json';
import { createNewGameState, type SaveManager } from '../save/saveManager';
import { CharacterCreator, type PlayerCharacter } from './CharacterCreator';
import { CreditsPanel } from './CreditsPanel';
import { preloadPanels } from './hudAssets';
import { LoadGamePanel } from './LoadGamePanel';
import { OptionsPanel } from './OptionsPanel';

type Panel = 'main' | 'load' | 'options' | 'credits' | 'creator';

interface Props {
  saves: SaveManager;
  /** Entra no jogo com o save escolhido (ou recém-criado). */
  onStart: (saveId: string) => void;
}

/** Chapa de cada botão do menu: public/sprites/menu/botao-N.png. */
const plate = (n: number) => ({ '--chapa': `url(${import.meta.env.BASE_URL}sprites/menu/botao-${n}.png)` }) as CSSProperties;

export function MainMenu({ saves, onStart }: Props) {
  const [panel, setPanel] = useState<Panel>('main');
  const hasSaves = saves.hasSaves();
  useEffect(preloadPanels, []);

  // Cada novo jogo ganha um save próprio, então não há o que sobrescrever.
  const startNewGame = (player: PlayerCharacter) => {
    onStart(saves.create(createNewGameState(player)).id);
  };

  return (
    <div className="main-menu">
      {panel !== 'creator' && (
        <header className="title-block">
          <h1 className="game-title">
            {gameInfo.title}
            <img src="sprites/menu/titulo.png" alt="" />
          </h1>
          <p className="game-subtitle">{gameInfo.subtitle}</p>
        </header>
      )}

      {panel === 'main' && (
        <nav className="menu-buttons" aria-label="Menu principal">
          <button className="menu-button" style={plate(1)} onClick={() => setPanel('creator')} autoFocus>
            Novo jogo
          </button>
          <button className="menu-button" style={plate(2)} onClick={() => setPanel('load')} disabled={!hasSaves}>
            Carregar jogo
          </button>
          <button className="menu-button" style={plate(3)} onClick={() => setPanel('options')}>
            Opções
          </button>
          <button className="menu-button" style={plate(4)} onClick={() => setPanel('credits')}>
            Créditos
          </button>
        </nav>
      )}

      {panel === 'load' && <LoadGamePanel saves={saves} onLoad={onStart} onClose={() => setPanel('main')} />}
      {panel === 'options' && <OptionsPanel onClose={() => setPanel('main')} />}
      {panel === 'credits' && <CreditsPanel onClose={() => setPanel('main')} />}
      {panel === 'creator' && <CharacterCreator onConfirm={startNewGame} onCancel={() => setPanel('main')} />}

      <footer className="version">v{gameInfo.version}</footer>
    </div>
  );
}
