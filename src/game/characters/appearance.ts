/**
 * Aparência de um personagem: corpo, peças e cores. Serve tanto para o jogador
 * (tela de criação) quanto para sortear NPCs pelo mapa com as mesmas peças.
 */

export type BodyType = 'masculino' | 'feminino';

/**
 * Corpos que o jogo usa. O feminino está fora por enquanto (pedido de kaleu), para não gerar no PixelLab cada arma e
 * cada roupa duas vezes. A arte dele continua em public/sprites; para voltar, basta pôr aqui.
 */
export const BODIES: readonly BodyType[] = ['masculino'];

/** Aparência num corpo que o jogo usa: quem veio de um save com outro corpo muda para o primeiro, com as mesmas cores. */
export const allowedAppearance = (a: Appearance): Appearance =>
  BODIES.includes(a.body) ? a : { ...a, body: BODIES[0], hair: a.hair && 'curto', beard: null };

/** Ordem de desenho das camadas, de baixo para cima. */
export const LAYER_ORDER = ['corpo', 'calca', 'camisa', 'maos', 'barba', 'cabelo'] as const;
export type LayerSlot = (typeof LAYER_ORDER)[number];

export interface Appearance {
  body: BodyType;
  /** id da peça de cabelo, ou null para careca. */
  hair: string | null;
  /** id da barba, ou null para sem barba. */
  beard: string | null;
  skin: string;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
}

export const SKIN_TONES = ['#f1c9a5', '#e0ac85', '#c98d63', '#b07448', '#8f5a35', '#734428', '#5a321d', '#3f2316'];
export const HAIR_COLORS = ['#1c1714', '#3b2619', '#5e3a22', '#7a3b1e', '#b0592a', '#c9a15c', '#8c8a86', '#e3ddd2'];
export const CLOTH_COLORS = ['#c2ad83', '#d6c3a0', '#7d8a6a', '#4f5c55', '#8c3f22', '#6b4a32', '#55687a', '#3c3a36'];

/** Peças disponíveis em cada corpo (cresce conforme novas peças forem geradas). */
export interface BodyCatalog {
  hair: string[];
  beard: string[];
}

export function defaultAppearance(body: BodyType, catalog: BodyCatalog): Appearance {
  return {
    body,
    hair: catalog.hair[0] ?? null,
    beard: null,
    skin: SKIN_TONES[3],
    hairColor: HAIR_COLORS[1],
    shirtColor: CLOTH_COLORS[0],
    pantsColor: CLOTH_COLORS[0],
  };
}

/** Sorteia uma aparência. `rng` devolve um número em [0, 1). */
export function randomAppearance(catalogs: Record<BodyType, BodyCatalog>, rng: () => number = Math.random): Appearance {
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
  const body = pick(BODIES);
  const cat = catalogs[body];
  return {
    body,
    hair: pick([null, ...cat.hair]),
    beard: cat.beard.length ? pick([null, ...cat.beard]) : null,
    skin: pick(SKIN_TONES),
    hairColor: pick(HAIR_COLORS),
    shirtColor: pick(CLOTH_COLORS),
    pantsColor: pick(CLOTH_COLORS),
  };
}

/** Passa para a próxima (ou anterior) opção de uma lista que inclui "nenhuma" (null). */
export function cycleOption(options: string[], current: string | null, step: 1 | -1): string | null {
  const all = [null, ...options];
  const i = all.indexOf(current);
  return all[(i + step + all.length) % all.length];
}
