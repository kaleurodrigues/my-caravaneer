import { useEffect, useRef, useState } from 'react';
import { createGame } from './game/createGame';
import { gameEvents } from './game/events';
import { SaveManager } from './save/saveManager';
import { MainMenu } from './ui/MainMenu';
import { WorldHud } from './ui/WorldHud';

const saves = new SaveManager(window.localStorage);

type Mode = 'loading' | 'menu' | 'world';

export function App() {
  const gameParent = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>('loading');

  useEffect(() => {
    const off = gameEvents.on('ready', () => setMode((m) => (m === 'loading' ? 'menu' : m)));
    const game = createGame(gameParent.current!);
    return () => {
      off();
      game.destroy(true);
    };
  }, []);

  const goTo = (next: Exclude<Mode, 'loading'>) => {
    gameEvents.emit('change-scene', next === 'menu' ? 'MainMenu' : 'World');
    setMode(next);
  };

  return (
    <div className="app">
      <div ref={gameParent} className="game-canvas" />
      <div className="ui-layer">
        {mode === 'menu' && <MainMenu saves={saves} onStart={() => goTo('world')} />}
        {mode === 'world' && <WorldHud saves={saves} onExit={() => goTo('menu')} />}
      </div>
    </div>
  );
}
