import { describe, expect, it } from 'vitest';
import { smoothPosition, type Path } from '../src/game/world/pathfinding';
import { line } from '../src/game/world/worldMap';

describe('movimento suave', () => {
  it('anda sobre a reta entre a origem e o destino, sem escadinha', () => {
    const tiles = line(0, 0, 10, 3);
    const path: Path = { tiles, hours: 1, bends: [0, tiles.length - 1] };
    for (let seg = 0; seg < tiles.length - 1; seg++) {
      for (const p of [0, 0.25, 0.5, 0.75]) {
        const [x, y] = smoothPosition(path, seg, p);
        // Todo ponto fica exatamente na reta y = 0,3x.
        expect(y).toBeCloseTo(x * 0.3, 6);
      }
    }
    expect(smoothPosition(path, tiles.length - 1, 0)).toEqual([10, 3]);
  });

  it('sem curvas marcadas, segue casa a casa', () => {
    const path: Path = { tiles: [[0, 0], [1, 0], [1, 1]], hours: 1 };
    expect(smoothPosition(path, 1, 0.5)).toEqual([1, 0.5]);
  });
});
