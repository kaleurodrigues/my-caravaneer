/**
 * Atributos do personagem e regras de distribuição de pontos na criação.
 * Nomes e regras são do próprio jogo; podem ser ajustados aqui sem mexer na tela.
 */

export const ATTRIBUTES = [
  { id: 'vigor', label: 'Vigor', hint: 'Vida, carga que consegue levar e resistência ao calor e à sede.' },
  { id: 'reflexos', label: 'Reflexos', hint: 'Iniciativa e quantas ações faz por turno no combate.' },
  { id: 'pontaria', label: 'Pontaria', hint: 'Chance de acertar com armas de fogo e de arremesso.' },
  { id: 'astucia', label: 'Astúcia', hint: 'Negociação, preços melhores e aprendizado de perícias.' },
] as const;

export type AttributeId = (typeof ATTRIBUTES)[number]['id'];
export type Attributes = Record<AttributeId, number>;

export const ATTR_MIN = 1;
export const ATTR_MAX = 10;
/** Valor inicial de cada atributo. */
export const ATTR_START = 4;
/** Pontos livres para distribuir além dos valores iniciais. */
export const FREE_POINTS = 4;
export const TOTAL_POINTS = ATTR_START * ATTRIBUTES.length + FREE_POINTS;

export function startingAttributes(): Attributes {
  return Object.fromEntries(ATTRIBUTES.map((a) => [a.id, ATTR_START])) as Attributes;
}

export function pointsLeft(attrs: Attributes): number {
  return TOTAL_POINTS - ATTRIBUTES.reduce((sum, a) => sum + attrs[a.id], 0);
}

/** Aumenta ou diminui um atributo se as regras permitirem; senão devolve o mesmo objeto. */
export function changeAttribute(attrs: Attributes, id: AttributeId, step: 1 | -1): Attributes {
  const next = attrs[id] + step;
  if (next < ATTR_MIN || next > ATTR_MAX) return attrs;
  if (step > 0 && pointsLeft(attrs) <= 0) return attrs;
  return { ...attrs, [id]: next };
}

/** Distribui todos os pontos ao acaso, respeitando mínimo e máximo. */
export function randomAttributes(rng: () => number = Math.random): Attributes {
  const attrs = Object.fromEntries(ATTRIBUTES.map((a) => [a.id, ATTR_MIN])) as Attributes;
  let left = TOTAL_POINTS - ATTR_MIN * ATTRIBUTES.length;
  while (left > 0) {
    const open = ATTRIBUTES.filter((a) => attrs[a.id] < ATTR_MAX);
    const pick = open[Math.floor(rng() * open.length)];
    attrs[pick.id]++;
    left--;
  }
  return attrs;
}

export const NAME_MAX_LENGTH = 20;

const NAMES = {
  masculino: ['Taren', 'Omar', 'Bastião', 'Kael', 'Duarte', 'Ravi', 'Jonas', 'Malek', 'Ciro', 'Ezra', 'Tobias', 'Hamid', 'Davi', 'Sílvio', 'Rurik', 'Nadir'],
  feminino: ['Samira', 'Inês', 'Lira', 'Dara', 'Yara', 'Neve', 'Tália', 'Rosa', 'Zaida', 'Iara', 'Marta', 'Selma', 'Nádia', 'Kira', 'Odete', 'Leila'],
} as const;

const SURNAMES = ['da Poeira', 'Ferrugem', 'do Poço Seco', 'Lonavelha', 'das Dunas', 'Sal', 'Cobre', 'do Vento', 'Sucata', 'Areia Funda'];

export function randomName(body: keyof typeof NAMES, rng: () => number = Math.random): string {
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
  return rng() < 0.5 ? pick(NAMES[body]) : `${pick(NAMES[body])} ${pick(SURNAMES)}`;
}
