import { statusOf, type MemberStats, type StatusId } from './stats';

/** O que a fome, a sede e o descanso fazem com o corpo, por dia. */
export const BODY_PER_DAY = {
  /** Peso corporal perdido sem comida nenhuma, e recuperado comendo o necessário. */
  noFood: -5,
  fed: 3,
  /** Saúde perdida sem água nenhuma. Cada ponto de Vigor tira 5% disso. */
  noWater: -30,
  /** Saúde perdida por quem está magro demais. */
  thin: -10,
  /** Saúde que volta parado, com comida e água. */
  rest: 5,
};
/** Abaixo deste peso a pessoa perde saúde. */
export const THIN = 75;

export type DeathCause = 'fome' | 'sede';

export const isThin = (m: MemberStats): boolean => statusOf(m, 'peso').now < THIN;
export const isDead = (m: MemberStats): boolean => statusOf(m, 'saude').now <= 0;

export function changeStatus(member: MemberStats, id: StatusId, change: number): void {
  const { now, max } = statusOf(member, id);
  member.status = { ...member.status, [id]: Math.min(max, Math.max(0, now + change)) };
}

/** Passa `days` dias no corpo de um membro. Devolve a causa, se ele morreu agora. */
export function liveThrough(member: MemberStats, days: number, { fed, watered, resting }: { fed: number; watered: number; resting: boolean }): DeathCause | null {
  if (isDead(member)) return null;
  const B = BODY_PER_DAY;
  changeStatus(member, 'peso', days * (fed >= 1 ? B.fed : B.noFood * (1 - fed)));
  const thirst = B.noWater * (1 - watered) * (1 - 0.05 * member.attributes.vigor);
  const hunger = isThin(member) ? B.thin : 0;
  let change = thirst + hunger;
  if (change === 0 && resting && fed >= 1 && watered >= 1) change = B.rest;
  if (change !== 0) changeStatus(member, 'saude', days * change);
  if (!isDead(member)) return null;
  return thirst < hunger ? 'sede' : 'fome';
}
