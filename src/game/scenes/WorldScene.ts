import Phaser from 'phaser';

/** Placeholder do mapa-múndi. Será construído nos próximos passos. */
export class WorldScene extends Phaser.Scene {
  constructor() {
    super('World');
  }

  create(): void {
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor('#c9a26b');
    this.add
      .text(width / 2, height / 2, 'Mapa-múndi em construção', {
        fontFamily: 'Georgia, serif',
        fontSize: '32px',
        color: '#2a1a14',
      })
      .setOrigin(0.5);
  }
}
