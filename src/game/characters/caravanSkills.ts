import { skillOf, type MemberStats, type SkillId } from './stats';

/**
 * Perícias que valem para a caravana inteira, com a regra do Caravaneer 2: o melhor membro conta
 * inteiro, o segundo pela metade, o terceiro por um terço... Na visão vale só o melhor.
 */
export const CARAVAN_SKILLS = ['visao', 'caca', 'coleta', 'medicina', 'veterinaria', 'mecanica', 'contrabando'] as const satisfies readonly SkillId[];
export type CaravanSkillId = (typeof CARAVAN_SKILLS)[number];

export function caravanSkill(members: readonly MemberStats[], id: CaravanSkillId): number {
  const levels = members.map((m) => skillOf(m, id)).sort((a, b) => b - a);
  if (id === 'visao') return levels[0] ?? 0;
  return levels.reduce((sum, level, i) => sum + level / (i + 1), 0);
}

/** Quanto a visão multiplica o raio normal: +1% a cada 5 pontos (100 = +20%). */
export const visionFactor = (members: readonly MemberStats[]): number => 1 + caravanSkill(members, 'visao') / 500;

/** O que a caravana consegue por dia, andando ou parada: comida da caça e feno da coleta, em kg. */
export function gatheredPerDay(members: readonly MemberStats[]): { food: number; hay: number } {
  return { food: caravanSkill(members, 'caca') / 50, hay: caravanSkill(members, 'coleta') / 10 };
}
