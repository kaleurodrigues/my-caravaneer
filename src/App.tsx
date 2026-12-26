import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { hudVars } from './ui/hudAssets';
import { createGame } from './game/createGame';
import { gameEvents } from './game/events';
import { WorldSession, setActiveSession } from './game/world/session';
import { SaveManager } from './save/saveManager';
import { BattleField, setActiveBattle } from './game/battle/field';
import { BattleHud } from './ui/BattleHud';
import { CampHud } from './ui/CampHud';
import { DevPanel } from './ui/DevPanel';
import { GameOver } from './ui/GameOver';
import { MainMenu } from './ui/MainMenu';
import { varyPlates } from './ui/plates';
import { TownHud } from './ui/TownHud';
import { WorldHud } from './ui/WorldHud';

const saves = new SaveManager(window.localStorage);

type Mode = 'loading' | 'menu' | 'world' | 'camp' | 'town' | 'battle';

const SCENES = { menu: 'MainMenu', world: 'World', camp: 'Camp', town: 'Town', battle: 'Battle' } as const;

export function App() {
  const gameParent = useRef<HTMLDivElement>(null);
  const uiLayer = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => varyPlates(uiLayer.current!), []);
  const [mode, setMode] = useState<Mode>('loading');
  /** Partida em andamento no mapa-múndi; grava no save de onde veio. */
  const [session, setSession] = useState<WorldSession | null>(null);
  const [saveId, setSaveId] = useState('');
  /** De onde o acampamento foi aberto, para voltar ao mesmo lugar. */
  const [campFrom, setCampFrom] = useState<'world' | 'town'>('world');
  const [generating, setGenerating] = useState(false);
  /** Campo de batalha de teste, aberto pelo menu Dev. */
  const [battle, setBattle] = useState<BattleField | null>(null);

  useEffect(() => {
    const off = gameEvents.on('ready', () => setMode((m) => (m === 'loading' ? 'menu' : m)));
    const game = createGame(gameParent.current!);
    return () => {
      off();
      game.destroy(true);
    };
  }, []);

  // Fechar a aba no meio da viagem não perde o progresso.
  useEffect(() => {
    if (!session) return;
    const onUnload = () => session.save();
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [session]);

  const goTo = (next: Exclude<Mode, 'loading'>) => {
    gameEvents.emit('change-scene', SCENES[next]);
    setMode(next);
  };

  const play = (saveId: string) => {
    const file = saves.load(saveId);
    if (!file) return;
    // Gerar o mundo leva um ou dois segundos: mostra o aviso antes de travar a tela.
    setGenerating(true);
    setTimeout(() => {
      const s = new WorldSession(file.state, (state) => saves.save(saveId, state), (state) => saves.addCheckpoint(saveId, state));
      s.save();
      // Jogo novo, ou save de antes dos pontos de volta: o primeiro ponto é o começo.
      if (!s.dead && !saves.checkpoints(saveId).length) saves.addCheckpoint(saveId, s.state);
      setSaveId(saveId);
      // A cena do mapa lê a sessão ativa ao começar, então ela vem antes da troca de cena.
      setActiveSession(s);
      setSession(s);
      setGenerating(false);
      goTo('world');
    }, 50);
  };

  /** Abre o acampamento onde a caravana está. O tempo não corre lá dentro. */
  const openCamp = () => {
    session?.stop();
    setCampFrom(mode === 'town' ? 'town' : 'world');
    goTo('camp');
  };

  /** Só em desenvolvimento: o campo onde se testa o movimento dos bonecos. O tempo não corre lá dentro. */
  const openBattle = () => {
    session?.stop();
    const field = new BattleField();
    // A cena lê o campo ativo ao começar, então ele vem antes da troca de cena.
    setActiveBattle(field);
    setBattle(field);
    goTo('battle');
  };

  // Clicar na localidade em que a caravana está, ou chegar a ela, abre o cenário dela.
  useEffect(
    () =>
      gameEvents.on('town-enter', () => {
        if (!session?.cityHere || session.dead) return;
        session.stop();
        goTo('town');
      }),
    [session],
  );

  const exitToMenu = () => {
    session?.stop();
    session?.save();
    setActiveSession(null);
    setSession(null);
    goTo('menu');
  };

  /** Depois de morrer: volta o save para um ponto anterior e abre de novo. */
  const restore = (index: number) => {
    saves.restore(saveId, index);
    setActiveSession(null);
    setSession(null);
    goTo('menu');
    play(saveId);
  };

  return (
    <div className="app" style={hudVars}>
      <div ref={gameParent} className="game-canvas" />
      <div ref={uiLayer} className="ui-layer">
        {mode === 'menu' && !generating && <MainMenu saves={saves} onStart={play} />}
        {generating && <div className="world-loading">Desenhando o mundo…</div>}
        {mode === 'world' && session && <WorldHud session={session} onExit={exitToMenu} onCamp={openCamp} />}
        {mode === 'camp' && session && <CampHud session={session} back={campFrom === 'town' ? 'Voltar à cidade' : 'Voltar ao mapa'} onLeave={() => goTo(campFrom)} />}
        {mode === 'town' && session && <TownHud session={session} onCamp={openCamp} onLeave={() => goTo('world')} />}
        {mode === 'battle' && battle && <BattleHud field={battle} onLeave={() => goTo('world')} />}
        {session && <GameOver session={session} checkpoints={() => saves.checkpoints(saveId)} onRestore={restore} onExit={exitToMenu} />}
        {import.meta.env.DEV && mode === 'world' && session && <DevPanel session={session} onBattle={openBattle} />}
      </div>
    </div>
  );
}
