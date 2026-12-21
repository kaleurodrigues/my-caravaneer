/**
 * Céu do deserto: luz do sol, fases da lua e quanto a caravana enxerga.
 *
 * A lua segue o ciclo real (29,5 dias entre duas luas novas). A fase muda o quanto ela
 * ilumina e também a hora em que está no céu: a lua nova acompanha o sol, a cheia nasce
 * ao pôr do sol e se põe ao amanhecer, a crescente ilumina o começo da noite e a
 * minguante, a madrugada.
 */

/** Dias de jogo entre duas luas novas. */
export const MOON_CYCLE = 29.53;
import { TILE_KM } from './terrain';

/**
 * Alcance da visão, em km, sem ajuda de itens. Valores reais para um deserto plano:
 * de dia, o horizonte de quem está sobre um camelo; à noite sem lua, o chão a poucas
 * dezenas de metros; sob a lua cheia, dunas e construções a um ou dois km.
 */
export const DAY_VISION_KM = 6;
export const DARK_VISION_KM = 0.05;
export const FULL_MOON_VISION_KM = 1.5;
/** Escuridão máxima da noite sobre o mapa, sem lua. */
const NIGHT_DARKNESS = 0.6;

export const MOON_PHASES = [
  'Lua nova',
  'Lua crescente',
  'Quarto crescente',
  'Crescente gibosa',
  'Lua cheia',
  'Minguante gibosa',
  'Quarto minguante',
  'Lua minguante',
] as const;

function smooth(v: number): number {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
}

/** Tempo absoluto em dias, a partir do dia 1 à meia-noite. */
export function absoluteDays(day: number, hour: number): number {
  return day - 1 + hour / 24;
}

/** Luz do sol, de 0 (noite) a 1 (dia). Amanhece das 5h às 7h e escurece das 18h às 20h. */
export function sunlight(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 7 && h <= 18) return 1;
  if (h > 18 && h < 20) return 1 - smooth((h - 18) / 2);
  if (h >= 5 && h < 7) return smooth((h - 5) / 2);
  return 0;
}

/** Posição no ciclo lunar, de 0 a 1: 0 é lua nova, 0,5 é lua cheia. */
export function moonAge(days: number, offset: number): number {
  const p = ((days + offset) % MOON_CYCLE) / MOON_CYCLE;
  return p < 0 ? p + 1 : p;
}

/** Fração do disco iluminado, de 0 (nova) a 1 (cheia). */
export function moonIllumination(age: number): number {
  return (1 - Math.cos(2 * Math.PI * age)) / 2;
}

/** Índice da fase em MOON_PHASES (8 fases). */
export function moonPhaseIndex(age: number): number {
  return Math.round(age * 8) % 8;
}

/**
 * Altura da lua no céu, de 0 (abaixo do horizonte) a 1 (no ponto mais alto).
 * A lua passa pelo alto 24h × idade depois do meio-dia: a nova ao meio-dia, a cheia à meia-noite.
 */
export function moonHeight(hour: number, age: number): number {
  const transit = 12 + 24 * age;
  const diff = ((hour - transit) % 24 + 36) % 24 - 12; // de -12 a 12 horas
  return Math.max(0, Math.cos((diff / 12) * Math.PI));
}

/** Luz da lua no chão, de 0 a 1. */
export function moonlight(hour: number, age: number): number {
  return moonIllumination(age) * Math.sqrt(moonHeight(hour, age));
}

export interface Sky {
  sun: number;
  moon: number;
  age: number;
  phase: number;
  phaseName: string;
  /** Raio de visão da caravana agora, em casas. */
  vision: number;
  /** O mesmo raio, em km. */
  visionKm: number;
  /** Escuridão sobre o mapa, de 0 a NIGHT_DARKNESS. */
  darkness: number;
}

export function skyAt(day: number, hour: number, offset: number): Sky {
  const age = moonAge(absoluteDays(day, hour), offset);
  const sun = sunlight(hour);
  const moon = moonlight(hour, age);
  const night = DARK_VISION_KM + (FULL_MOON_VISION_KM - DARK_VISION_KM) * moon;
  const visionKm = night + (DAY_VISION_KM - night) * sun;
  const phase = moonPhaseIndex(age);
  return {
    sun,
    moon,
    age,
    phase,
    phaseName: MOON_PHASES[phase],
    vision: visionKm / TILE_KM,
    visionKm,
    darkness: NIGHT_DARKNESS * (1 - sun) * (1 - 0.5 * moon),
  };
}
