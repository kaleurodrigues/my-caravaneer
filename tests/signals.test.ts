import { describe, expect, it } from 'vitest';
import { registerSignalSource, seenSignals, signalBonusKm, type SignalContext } from '../src/game/world/signals';
import { MOON_CYCLE, skyAt } from '../src/game/world/sky';
import type { Settlement } from '../src/game/world/worldMap';

const city: Settlement = { id: 'c', name: 'C', type: 'cidade', x: 100, y: 100, region: 0, faction: 'xerifes' };
const village: Settlement = { ...city, id: 'v', type: 'vilarejo-pequeno', x: 0, y: 100 };

function ctx(hour: number, extraKm = 0): SignalContext {
  // Lua nova: noite fechada, visão mínima.
  const sky = skyAt(1, hour, 0 * MOON_CYCLE);
  return { sky, visionKm: sky.visionKm + extraKm, settlements: [city, village], settlementType: (s) => s.type };
}

describe('sinais vistos de longe', () => {
  it('luz só à noite e fumaça só de dia', () => {
    expect(signalBonusKm('luzes-cidade', ctx(0).sky)).toBe(40);
    expect(signalBonusKm('luzes-cidade', ctx(12).sky)).toBe(0);
    expect(signalBonusKm('fumaca-cidade', ctx(12).sky)).toBe(50);
    expect(signalBonusKm('fumaca-cidade', ctx(0).sky)).toBe(0);
  });

  it('à noite as luzes da cidade aparecem além do raio de visão', () => {
    // 6 casas = 30 km: fora da visão (4 km), dentro do alcance das luzes (44 km).
    const seen = seenSignals(ctx(0), 106, 100);
    expect(seen.map((s) => s.id)).toEqual(['c:luz']);
  });

  it('perto também se vê a fumaça; longe demais não aparece', () => {
    expect(seenSignals(ctx(12), 101, 100).map((s) => s.id)).toEqual(['c:fumaca']);
    expect(seenSignals(ctx(0), 120, 100)).toEqual([]);
  });

  it('de dia a fumaça vai mais longe que a visão', () => {
    // 10 casas = 50 km: além dos 25 km de visão, dentro dos 75 km da fumaça.
    expect(seenSignals(ctx(12), 110, 100).map((s) => s.id)).toEqual(['c:fumaca']);
  });

  it('o alcance do sinal soma com a visão: um item de visão leva o sinal mais longe', () => {
    // 10 casas = 50 km: fora dos 44 km (4 + 40) sem item, dentro com +10 km de visão.
    expect(seenSignals(ctx(0), 110, 100)).toEqual([]);
    expect(seenSignals(ctx(0, 10), 110, 100).map((s) => s.id)).toEqual(['c:luz']);
  });

  it('fontes novas entram no cálculo', () => {
    const remove = registerSignalSource(() => [{ id: 'npc:lanterna', kind: 'lanterna', x: 50, y: 50, strength: 1 }]);
    expect(seenSignals(ctx(0), 52, 50).map((s) => s.id)).toEqual(['npc:lanterna']);
    remove();
    expect(seenSignals(ctx(0), 52, 50)).toEqual([]);
  });
});
