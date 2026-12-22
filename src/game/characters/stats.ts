import { equipmentWeight, type Equipment } from '../items/items';
import type { AttributeId, Attributes } from './attributes';
import { SPECIALTY_BONUS, type DrawbackId } from './traits';

/**
 * Status, carga pessoal e perícias de um membro, calculados a partir dos atributos iniciais.
 * Só o que mudou durante o jogo fica no save; o resto é sempre recalculado, então dá para ajustar
 * o balanceamento aqui sem mexer nos saves.
 */

export const STATUS = [
  { id: 'saude', label: 'Saúde', hint: 'Máximo = 50 + 10 × Vigor' },
  { id: 'peso', label: 'Peso corporal', hint: '100 é o peso saudável. Sem comida, cai; abaixo de 75, a pessoa perde Saúde' },
  { id: 'moral', label: 'Moral', hint: 'De 0 a 100. Comida gostosa e descanso aumentam; fome e sede diminuem' },
  { id: 'ap', label: 'AP', hint: 'Pontos de ação por turno = 6 + metade dos Reflexos' },
] as const;
export type StatusId = (typeof STATUS)[number]['id'];

/** Cada perícia começa em 2 × atributo principal + atributo secundário e vai até 100. */
export const SKILLS = [
  { id: 'medicina', label: 'Medicina', main: 'astucia', second: 'reflexos' },
  { id: 'veterinaria', label: 'Veterinária', main: 'astucia', second: 'vigor' },
  { id: 'mecanica', label: 'Mecânica', main: 'astucia', second: 'pontaria' },
  { id: 'primeiros-socorros', label: 'Primeiros socorros', main: 'reflexos', second: 'astucia' },
  { id: 'pistolas', label: 'Pistolas', main: 'pontaria', second: 'reflexos' },
  { id: 'rifles', label: 'Rifles', main: 'pontaria', second: 'astucia' },
  { id: 'bestas', label: 'Bestas', main: 'pontaria', second: 'astucia' },
  { id: 'submetralhadoras', label: 'Submetralhadoras', main: 'reflexos', second: 'pontaria' },
  { id: 'escopetas', label: 'Escopetas', main: 'reflexos', second: 'vigor' },
  { id: 'metralhadoras', label: 'Metralhadoras', main: 'vigor', second: 'pontaria' },
  { id: 'lanca-chamas', label: 'Lança-chamas', main: 'vigor', second: 'astucia' },
  { id: 'lanca-foguetes', label: 'Lança-foguetes', main: 'astucia', second: 'pontaria' },
  { id: 'arremessar', label: 'Arremessar', main: 'reflexos', second: 'pontaria' },
  { id: 'facas', label: 'Facas', main: 'reflexos', second: 'pontaria' },
  { id: 'espadas', label: 'Espadas', main: 'reflexos', second: 'vigor' },
  { id: 'contusao', label: 'Armas de contusão', main: 'vigor', second: 'reflexos' },
  { id: 'desarmada', label: 'Luta desarmada', main: 'vigor', second: 'reflexos' },
  { id: 'tolerancia-dor', label: 'Tolerância à dor', main: 'vigor', second: 'astucia' },
  { id: 'caca', label: 'Caça', main: 'pontaria', second: 'reflexos' },
  { id: 'coleta', label: 'Coleta', main: 'astucia', second: 'vigor' },
  { id: 'contrabando', label: 'Contrabando', main: 'astucia', second: 'reflexos' },
  { id: 'visao', label: 'Visão', main: 'pontaria', second: 'astucia' },
] as const satisfies readonly { id: string; label: string; main: AttributeId; second: AttributeId }[];
export type SkillId = (typeof SKILLS)[number]['id'];

export const START_MORALE = 70;
const MYOPIC_VISION_MAX = 30;

export interface MemberStats {
  attributes: Attributes;
  /** Perícia que começa com bônus. */
  specialty?: SkillId;
  drawback?: DrawbackId;
  /** O que veste em cada campo. */
  equipment?: Equipment;
  /** Valor atual de cada status que já mudou. */
  status?: Partial<Record<StatusId, number>>;
  /** Pontos ganhos em cada perícia, além do valor inicial. */
  skills?: Partial<Record<SkillId, number>>;
  /** Experiência total. */
  xp?: number;
  /** Pontos de nível já distribuídos. */
  spent?: { attribute: number; skill: number };
}

export function statusMax(member: MemberStats, id: StatusId): number {
  const { attributes, drawback } = member;
  if (id === 'saude') return 50 + 10 * attributes.vigor - (drawback === 'fragil' ? 20 : 0);
  if (id === 'ap') return Math.max(1, 6 + Math.floor(attributes.reflexos / 2) - (drawback === 'lento' ? 1 : 0) - overloadAp(member));
  return 100;
}

/** Valor atual e máximo de um status. */
export function statusOf(member: MemberStats, id: StatusId): { now: number; max: number } {
  const max = statusMax(member, id);
  const now = member.status?.[id] ?? (id === 'moral' ? (member.drawback === 'pessimista' ? 50 : START_MORALE) : max);
  return { now: Math.min(now, max), max };
}

export const skillMax = (member: MemberStats, id: SkillId): number => (id === 'visao' && member.drawback === 'miope' ? MYOPIC_VISION_MAX : 100);

export function skillOf(member: MemberStats, id: SkillId): number {
  const { main, second } = SKILLS.find((s) => s.id === id)!;
  const start = 2 * member.attributes[main] + member.attributes[second] + (member.specialty === id ? SPECIALTY_BONUS : 0);
  return Math.min(start + (member.skills?.[id] ?? 0), skillMax(member, id));
}

/** Quanto a pessoa consegue levar no corpo, em kg. */
export function carryLimit({ attributes, drawback }: MemberStats): number {
  const full = 10 + 3 * attributes.vigor;
  return drawback === 'costas-ruins' ? Math.max(5, full - 8) : full;
}

/** AP perdidos por carregar peso demais: 1 a cada 10% (começados) acima da carga pessoal. */
export function overloadAp(member: MemberStats): number {
  const limit = carryLimit(member);
  // Arredonda antes: a soma dos pesos traz restos como 11,000000000000002.
  const over = Math.round((equipmentWeight(member.equipment ?? {}) - limit) * 1000) / 1000;
  return over > 0 ? Math.ceil(over / (limit / 10)) : 0;
}
