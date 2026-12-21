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
  /** Save em jogo agora; é nele que o progresso será gravado. */
  const [activeSaveId, setActiveSaveId] = useState<string | null>(null);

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

  const play = (saveId: string) => {
    setActiveSaveId(saveId);
    goTo('world');
  };

  const exitToMenu = () => {
    setActiveSaveId(null);
    goTo('menu');
  };

  return (
    <div className="app">
      <div ref={gameParent} className="game-canvas" />
      <div className="ui-layer">
        {mode === 'menu' && <MainMenu saves={saves} onStart={play} />}
        {mode === 'world' && activeSaveId && <WorldHud saves={saves} saveId={activeSaveId} onExit={exitToMenu} />}
      </div>
    </div>
  );
}
