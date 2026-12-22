import { ATTR_MAX, type AttributeId } from './attributes';
import { skillMax, skillOf, type MemberStats, type SkillId } from './stats';

/**
 * Experiência, nível e pontos para distribuir. Os números do balanceamento ficam todos aqui.
 */
export const SKILL_POINTS_PER_LEVEL = 10;
/** A cada tantos níveis (4, 8, 12...) vem um ponto de atributo. */
export const LEVELS_PER_ATTRIBUTE = 4;

export interface Points {
  attribute: number;
  skill: number;
}

/** Pontos postos em cada atributo e perícia, ainda não confirmados. */
export interface Allocation {
  attributes: Partial<Record<AttributeId, number>>;
  skills: Partial<Record<SkillId, number>>;
}
export const emptyAllocation = (): Allocation => ({ attributes: {}, skills: {} });

/** Experiência total para chegar a um nível: cada nível custa 100 a mais que o anterior. */
export const xpForLevel = (level: number): number => 50 * level * (level - 1);

export function levelOf(member: MemberStats): number {
  let level = 1;
  while ((member.xp ?? 0) >= xpForLevel(level + 1)) level++;
  return level;
}

/** Experiência que a pessoa aproveita: +5% por ponto de Astúcia, e Cabeça-dura ganha 25% menos. */
export function xpGain(member: MemberStats, base: number): number {
  return Math.round(base * (1 + 0.05 * member.attributes.astucia) * (member.drawback === 'cabeca-dura' ? 0.75 : 1));
}

const sum = (o: Partial<Record<string, number>>) => Object.values(o).reduce<number>((a, b) => a + (b ?? 0), 0);

/** Pontos que sobram, já descontando `draft`. */
export function pointsAvailable(member: MemberStats, draft: Allocation = emptyAllocation()): Points {
  const level = levelOf(member);
  return {
    attribute: Math.floor(level / LEVELS_PER_ATTRIBUTE) - (member.spent?.attribute ?? 0) - sum(draft.attributes),
    skill: (level - 1) * SKILL_POINTS_PER_LEVEL - (member.spent?.skill ?? 0) - sum(draft.skills),
  };
}

/** Como o membro fica com os pontos de `draft`; não muda o original. */
export function withAllocation<T extends MemberStats>(member: T, draft: Allocation): T {
  const attributes = { ...member.attributes };
  const skills = { ...member.skills };
  for (const [id, n] of Object.entries(draft.attributes)) attributes[id as AttributeId] += n;
  for (const [id, n] of Object.entries(draft.skills)) skills[id as SkillId] = (skills[id as SkillId] ?? 0) + n;
  const spent = {
    attribute: (member.spent?.attribute ?? 0) + sum(draft.attributes),
    skill: (member.spent?.skill ?? 0) + sum(draft.skills),
  };
  return { ...member, attributes, skills, spent };
}

export function canRaiseAttribute(member: MemberStats, draft: Allocation, id: AttributeId): boolean {
  return pointsAvailable(member, draft).attribute > 0 && withAllocation(member, draft).attributes[id] < ATTR_MAX;
}

export function canRaiseSkill(member: MemberStats, draft: Allocation, id: SkillId): boolean {
  const after = withAllocation(member, draft);
  return pointsAvailable(member, draft).skill > 0 && skillOf(after, id) < skillMax(after, id);
}

/** Põe (+1) ou tira (-1) um ponto do rascunho, se puder; senão devolve o mesmo objeto. */
export function changeDraft(member: MemberStats, draft: Allocation, kind: 'attributes' | 'skills', id: AttributeId | SkillId, step: 1 | -1): Allocation {
  const group = draft[kind] as Partial<Record<string, number>>;
  const now = group[id] ?? 0;
  const ok =
    step < 0 ? now > 0 : kind === 'attributes' ? canRaiseAttribute(member, draft, id as AttributeId) : canRaiseSkill(member, draft, id as SkillId);
  return ok ? { ...draft, [kind]: { ...group, [id]: now + step } } : draft;
}
