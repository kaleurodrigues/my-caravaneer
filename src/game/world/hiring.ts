import type { PlayerData } from '../../save/saveManager';
import { BODIES, randomAppearance, type BodyCatalog, type BodyType } from '../characters/appearance';
import { ATTR_MAX, randomAttributes, randomName } from '../characters/attributes';
import { emptyAllocation, levelOf, pointsAvailable, withAllocation, xpForLevel } from '../characters/progress';
import { SKILLS, SKILL_MAX, skillOf, type SkillId } from '../characters/stats';
import { START_EQUIPMENT } from '../items/items';
import type { Faction, SettlementType } from './worldMap';

/**
 * Contratação de membros. Como no Caravaneer 2, o salário é semanal e combinado na contratação; os números
 * são do nosso balanceamento e ficam todos aqui.
 */
export const WEEK = 7;

/** Quem procura trabalho em cada tipo de localidade: quantos e de que nível. */
export const APPLICANTS: Record<SettlementType, { count: number; levels: readonly [number, number] }> = {
  'vilarejo-pequeno': { count: 1, levels: [1, 2] },
  'vilarejo-medio': { count: 2, levels: [1, 2] },
  'vilarejo-grande': { count: 3, levels: [1, 4] },
  cidade: { count: 5, levels: [1, 8] },
  'forte-pequeno': { count: 2, levels: [2, 4] },
  'forte-medio': { count: 3, levels: [2, 6] },
};

/** No que a gente de cada facção costuma ser boa. */
export const FACTION_SKILLS: Record<Faction, readonly SkillId[]> = {
  nomades: ['caca', 'visao', 'veterinaria', 'bestas', 'facas'],
  xerifes: ['rifles', 'pistolas', 'escopetas', 'primeiros-socorros'],
  aguadeiros: ['coleta', 'medicina', 'primeiros-socorros', 'bestas'],
  sucateiros: ['mecanica', 'contusao', 'contrabando', 'lanca-chamas'],
  legiao: ['rifles', 'metralhadoras', 'submetralhadoras', 'tolerancia-dor'],
};
/** Chance de cada perícia forte ser uma das da facção. */
const TYPICAL = 0.8;
/** Parte dos candidatos que vai embora a cada semana. */
const TURNOVER = 0.5;
/** Cabelos e barbas que um contratado pode ter. */
const LOOKS: Record<BodyType, BodyCatalog> = { masculino: { hair: ['curto'], beard: [] }, feminino: { hair: ['rabo'], beard: [] } };

/** Alguém que pode ser contratado, com o salário que pede. */
export interface Applicant extends PlayerData {
  salary: number;
}
/** Um contratado da caravana. */
export interface HiredMember extends Applicant {
  /** Até que dia o salário já está pago. */
  paidUntil: number;
}
/** Candidatos de uma localidade. */
export interface HiringState {
  /** Dia em que a lista foi renovada pela última vez. */
  at: number;
  list: Applicant[];
}

/** Salário por semana: 40, mais 20 por nível acima do primeiro e metade da melhor perícia, de 5 em 5. */
export function salaryOf(member: PlayerData): number {
  const best = Math.max(...SKILLS.map((s) => skillOf(member, s.id)));
  return Math.round((40 + 20 * (levelOf(member) - 1) + best / 2) / 5) * 5;
}

export function newApplicant(faction: Faction, [low, high]: readonly [number, number], taken: readonly string[] = [], rng: () => number = Math.random): Applicant {
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
  const skill = (not?: SkillId): SkillId => {
    const list = (rng() < TYPICAL ? FACTION_SKILLS[faction] : SKILLS.map((s) => s.id)).filter((id) => id !== not);
    return pick(list);
  };
  const best = skill();
  const other = skill(best);
  const { main } = SKILLS.find((s) => s.id === best)!;

  // O atributo da melhor perícia fica com o maior valor sorteado.
  const attributes = randomAttributes(rng);
  const top = (Object.keys(attributes) as (keyof typeof attributes)[]).reduce((a, b) => (attributes[b] > attributes[a] ? b : a));
  [attributes[main], attributes[top]] = [attributes[top], attributes[main]];

  // Os níveis baixos são mais comuns.
  const level = low + Math.floor(rng() ** 1.6 * (high - low + 1));
  const appearance = randomAppearance(LOOKS, rng);
  let name = randomName(BODIES[0], rng);
  for (let i = 0; i < 20 && taken.includes(name); i++) name = randomName(BODIES[0], rng);

  const base: PlayerData = { name, appearance, attributes, equipment: { ...START_EQUIPMENT }, xp: xpForLevel(level) };
  // Já vem com os pontos de nível gastos: a maior parte na melhor perícia, o resto na outra.
  const points = pointsAvailable(base);
  const draft = emptyAllocation();
  if (points.attribute > 0) {
    const room = Math.min(points.attribute, ATTR_MAX - attributes[main]);
    if (room > 0) draft.attributes[main] = room;
  }
  const grown = withAllocation(base, draft);
  const major = Math.min(Math.round(points.skill * 0.65), SKILL_MAX - skillOf(grown, best));
  const minor = Math.min(points.skill - major, SKILL_MAX - skillOf(grown, other));
  if (major > 0) draft.skills[best] = major;
  if (minor > 0) draft.skills[other] = minor;
  const member = withAllocation(base, draft);
  return { ...member, salary: salaryOf(member) };
}

/** A lista de uma localidade em `day`: a cada semana, uma parte vai embora e chega gente nova. */
export function refreshApplicants(state: HiringState | undefined, day: number, faction: Faction, type: SettlementType, taken: readonly string[] = [], rng: () => number = Math.random): HiringState {
  const { count, levels } = APPLICANTS[type];
  const fill = (list: Applicant[]): Applicant[] => {
    const out = [...list];
    while (out.length < count) out.push(newApplicant(faction, levels, [...taken, ...out.map((a) => a.name)], rng));
    return out;
  };
  if (!state) return { at: day, list: fill([]) };
  const weeks = Math.floor((day - state.at) / WEEK);
  if (weeks <= 0) return state;
  let { list } = state;
  for (let i = 0; i < Math.min(weeks, 10); i++) list = fill(list.filter(() => rng() >= TURNOVER));
  return { at: state.at + weeks * WEEK, list };
}
