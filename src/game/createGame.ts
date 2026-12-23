import Phaser from 'phaser';
import { gameEvents } from './events';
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
    scene: [BootScene, MainMenuScene, WorldScene, CampScene, TownScene],
  });

  const off = gameEvents.on('change-scene', (key) => {
    // O mapa dorme enquanto o acampamento ou a cidade está aberta: na volta, zoom e posição são os mesmos.
    if (key === 'Camp' || key === 'Town') {
      if (game.scene.isActive('World')) game.scene.sleep('World');
      game.scene.stop(key === 'Camp' ? 'Town' : 'Camp');
      game.scene.start(key);
      return;
    }
    if (key === 'World' && game.scene.isSleeping('World')) {
      game.scene.stop('Camp');
      game.scene.stop('Town');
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
