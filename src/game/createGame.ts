import Phaser from 'phaser';
import { gameEvents } from './events';
import { BattleScene } from './scenes/BattleScene';
import { BootScene } from './scenes/BootScene';
import { CampScene } from './scenes/CampScene';
import { MainMenuScene } from './scenes/MainMenuScene';
import { TownScene } from './scenes/TownScene';
import { WorldScene } from './scenes/WorldScene';

export function createGame(parent: HTMLElement): Phaser.Game {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#1a0f0a',
    // Pixel art: escala sem borrar.
    pixelArt: true,
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || 1280,
      height: parent.clientHeight || 720,
    },
    scene: [BootScene, MainMenuScene, WorldScene, CampScene, TownScene, BattleScene],
  });

  const off = gameEvents.on('change-scene', (key) => {
    const over = ['Camp', 'Town', 'Battle'] as const;
    // O mapa dorme enquanto o acampamento, a cidade ou o campo está aberto: na volta, zoom e posição são os mesmos.
    if (over.some((k) => k === key)) {
      if (game.scene.isActive('World')) game.scene.sleep('World');
      for (const other of over) if (other !== key) game.scene.stop(other);
      game.scene.start(key);
      return;
    }
    if (key === 'World' && game.scene.isSleeping('World')) {
      for (const other of over) game.scene.stop(other);
      game.scene.wake('World');
      return;
    }
    for (const scene of game.scene.getScenes(true)) {
      if (scene.scene.key !== key) scene.scene.stop();
    }
    game.scene.start(key);
  });
  game.events.once(Phaser.Core.Events.DESTROY, off);

  return game;
}
