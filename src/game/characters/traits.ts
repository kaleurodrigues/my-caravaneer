/**
 * Desvantagens que um personagem pode ter. Cada um tem no máximo uma especialidade
 * (+SPECIALTY_BONUS numa perícia) e uma desvantagem, e quem pega a especialidade precisa da desvantagem.
 */
export const SPECIALTY_BONUS = 15;

export const DRAWBACKS = [
  { id: 'fragil', label: 'Frágil', hint: '-20 de Saúde máxima.' },
  { id: 'lento', label: 'Lento', hint: '-1 AP por turno.' },
  { id: 'costas-ruins', label: 'Costas ruins', hint: '-8 kg de carga pessoal.' },
  { id: 'maos-tremulas', label: 'Mãos trêmulas', hint: '-10% de acerto com qualquer arma.' },
  { id: 'miope', label: 'Míope', hint: '-15% de acerto além de 5 casas, e a perícia Visão não passa de 30.' },
  { id: 'cabeca-dura', label: 'Cabeça-dura', hint: 'Ganha 25% menos experiência.' },
  { id: 'pessimista', label: 'Pessimista', hint: 'Moral começa em 50 e cai 50% mais.' },
  { id: 'sedento', label: 'Sedento', hint: 'Bebe 6 litros de água por dia, em vez de 4.' },
  { id: 'glutao', label: 'Glutão', hint: 'Come 1,5 kg de comida por dia, em vez de 1.' },
  { id: 'dependente', label: 'Dependente', hint: 'Usa 1 remédio a cada 3 dias. Sem ele, perde 5 de moral por dia.' },
] as const;
export type DrawbackId = (typeof DRAWBACKS)[number]['id'];

/** Comida (kg) e água (L) que os membros gastam por dia além do normal. */
export function extraPerDay(members: readonly { drawback?: DrawbackId }[]): { food: number; water: number } {
  const count = (id: DrawbackId) => members.filter((m) => m.drawback === id).length;
  return { food: 0.5 * count('glutao'), water: 2 * count('sedento') };
}
