import { describe, expect, it } from 'vitest';
import { formatDate } from '../src/game/world/calendar';

describe('calendário', () => {
  it('mostra dia, mês e ano a partir de 1º de julho de 2080', () => {
    expect(formatDate(1)).toBe('01-JUL-80');
    expect(formatDate(25)).toBe('25-JUL-80');
    expect(formatDate(31)).toBe('31-JUL-80');
    expect(formatDate(32)).toBe('01-AGO-80');
  });

  it('vira o ano', () => {
    expect(formatDate(184)).toBe('31-DEZ-80');
    expect(formatDate(185)).toBe('01-JAN-81');
  });
});
