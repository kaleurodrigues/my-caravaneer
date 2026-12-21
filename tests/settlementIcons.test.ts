import { describe, expect, it } from 'vitest';
import { ICON_VARIANTS, iconFiles, iconVariant } from '../src/game/world/settlementIcons';
import { FACTIONS, SETTLEMENT_TYPES, getWorldMap } from '../src/game/world/worldMap';

describe('ícones de localidade', () => {
  it('cada localidade tem sempre a mesma variante, dentro do limite do tipo', () => {
    for (const s of getWorldMap().settlements) {
      const v = iconVariant(s.id, s.type);
      expect(v).toBe(iconVariant(s.id, s.type));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(ICON_VARIANTS[s.type]);
    }
  });

  it('as variantes se espalham pelo mapa', () => {
    const used = new Set(getWorldMap().settlements.map((s) => iconVariant(s.id, 'vilarejo-pequeno')));
    expect(used.size).toBe(ICON_VARIANTS['vilarejo-pequeno']);
  });

  it('lista um arquivo por variante de cada tipo, em cada facção', () => {
    const total = FACTIONS.length * SETTLEMENT_TYPES.reduce((n, t) => n + ICON_VARIANTS[t], 0);
    const files = iconFiles();
    expect(files).toHaveLength(total);
    expect(new Set(files.map((f) => f.key)).size).toBe(total);
  });
});
