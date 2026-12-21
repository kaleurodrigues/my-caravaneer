import { describe, expect, it } from 'vitest';
import { bearing, compassPoint } from '../src/game/world/bearing';

describe('bearing', () => {
  it('mede a partir do norte, no sentido horário', () => {
    expect(bearing(0, 0, 0, -10)).toBe(0);
    expect(bearing(0, 0, 10, 0)).toBe(90);
    expect(bearing(0, 0, 0, 10)).toBe(180);
    expect(bearing(0, 0, -10, 0)).toBe(270);
    expect(bearing(0, 0, 10, -10)).toBe(45);
    expect(bearing(0, 0, -1, -1000)).toBe(0);
  });

  it('dá o rumo mais próximo', () => {
    expect(compassPoint(0)).toBe('N');
    expect(compassPoint(22)).toBe('N');
    expect(compassPoint(23)).toBe('NE');
    expect(compassPoint(90)).toBe('L');
    expect(compassPoint(200)).toBe('S');
    expect(compassPoint(250)).toBe('O');
    expect(compassPoint(350)).toBe('N');
  });
});
