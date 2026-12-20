import Phaser from 'phaser';

/** Primeira cena: no futuro carrega sprites, sons e fontes. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    // Ainda não há arte. Quando houver, carregue aqui, por exemplo:
    // this.load.image('logo', 'assets/logo.png');
  }

  create(): void {
    this.scene.start('MainMenu');
  }
}
