import { describe, expect, it } from 'vitest';
import {
  DARK_VISION_KM,
  DAY_VISION_KM,
  FULL_MOON_VISION_KM,
  MOON_CYCLE,
  moonHeight,
  moonIllumination,
  moonPhaseIndex,
  skyAt,
  sunlight,
} from '../src/game/world/sky';

/** Deslocamento que põe o dia 1, à meia-noite, na idade lunar pedida. */
const at = (age: number) => age * MOON_CYCLE;

describe('céu', () => {
  it('sol: dia claro, noite escura e transições suaves', () => {
    expect(sunlight(12)).toBe(1);
    expect(sunlight(0)).toBe(0);
    expect(sunlight(19)).toBeCloseTo(0.5);
    expect(sunlight(6)).toBeCloseTo(0.5);
  });

  it('iluminação e nome das fases', () => {
    expect(moonIllumination(0)).toBeCloseTo(0);
    expect(moonIllumination(0.5)).toBeCloseTo(1);
    expect(moonIllumination(0.25)).toBeCloseTo(0.5);
    expect(moonPhaseIndex(0)).toBe(0);
    expect(moonPhaseIndex(0.5)).toBe(4);
    expect(moonPhaseIndex(0.99)).toBe(0);
  });

  it('a lua cheia fica alta à meia-noite e a crescente no começo da noite', () => {
    expect(moonHeight(0, 0.5)).toBeCloseTo(1);
    expect(moonHeight(12, 0.5)).toBe(0);
    expect(moonHeight(18, 0.25)).toBeCloseTo(1);
    expect(moonHeight(6, 0.25)).toBe(0);
    expect(moonHeight(6, 0.75)).toBeCloseTo(1);
  });

  it('raio de visão: dia, lua cheia e lua nova', () => {
    expect(skyAt(1, 12, at(0)).visionKm).toBeCloseTo(DAY_VISION_KM);
    expect(skyAt(1, 0, at(0.5)).visionKm).toBeCloseTo(FULL_MOON_VISION_KM, 1);
    expect(skyAt(1, 0, at(0)).visionKm).toBeCloseTo(DARK_VISION_KM, 1);
    expect(skyAt(1, 0, at(0.5)).phaseName).toBe('Lua cheia');
  });

  it('a noite sem lua é mais escura que a de lua cheia', () => {
    expect(skyAt(1, 0, at(0)).darkness).toBeGreaterThan(skyAt(1, 0, at(0.5)).darkness);
    expect(skyAt(1, 12, at(0)).darkness).toBe(0);
  });
});
