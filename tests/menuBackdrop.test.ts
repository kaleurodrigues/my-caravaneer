import { describe, expect, it } from 'vitest';
import { paintBackdrop } from '../src/game/scenes/menuBackdrop';

describe('fundo do menu em pixel art', () => {
  it('pinta o fundo inteiro e deixa só as dunas da frente na camada de cima', () => {
    const art = paintBackdrop(200, 150);
    expect(art.back.length).toBe(200 * 150 * 4);
    // Fundo opaco em todo lugar.
    for (let i = 3; i < art.back.length; i += 4) expect(art.back[i]).toBe(255);
    // Frente: transparente no céu, opaca no pé da tela.
    expect(art.front[3]).toBe(0);
    expect(art.front[(149 * 200 + 100) * 4 + 3]).toBe(255);
  });

  it('sai sempre igual para o mesmo tamanho', () => {
    expect(paintBackdrop(120, 90).back).toEqual(paintBackdrop(120, 90).back);
  });
});
