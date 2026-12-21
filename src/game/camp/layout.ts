/**
 * O acampamento da caravana: cada função da gestão é um objeto no chão, clicado para abrir.
 * As posições são em casas isométricas (losango de 64 x 32 px), com (0, 0) no meio do acampamento.
 */

export type CampStationId = 'gerenciamento' | 'oficina' | 'equipamento' | 'membros' | 'cargas' | 'transportes';

export interface CampObject {
  /** Nome da arte em public/sprites/acampamento. */
  art: string;
  tx: number;
  ty: number;
}

export interface CampStation {
  id: CampStationId;
  label: string;
  objects: CampObject[];
}

export const CAMP_STATIONS: CampStation[] = [
  { id: 'gerenciamento', label: 'Gerenciamento', objects: [{ art: 'tenda', tx: -2.35, ty: -1.85 }] },
  { id: 'oficina', label: 'Oficina', objects: [{ art: 'oficina', tx: 0.7, ty: -4.9 }] },
  { id: 'equipamento', label: 'Equipamento', objects: [{ art: 'equipamento', tx: -4.6, ty: 1.6 }] },
  { id: 'membros', label: 'Membros', objects: [{ art: 'fogueira', tx: 1, ty: 1 }] },
  { id: 'cargas', label: 'Cargas', objects: [{ art: 'cargas', tx: -0.6, ty: 5 }] },
  {
    id: 'transportes',
    label: 'Transportes',
    objects: [
      { art: 'transportes', tx: 4.1, ty: -2.3 },
      { art: 'fardo', tx: 5.9, ty: -3.1 },
      { art: 'cocho', tx: 8.1, ty: 0.5 },
    ],
  },
];

/** Enfeites em volta: não abrem nada. */
export const CAMP_DECOR: CampObject[] = [
  { art: 'tronco', tx: 1.1, ty: -0.35 },
  { art: 'esteira', tx: -0.6, ty: 1.9 },
  { art: 'pedra-0', tx: -5.1, ty: 3.9 },
  { art: 'pedra-1', tx: 2.6, ty: 4 },
  { art: 'pedra-1', tx: 5.6, ty: -5.2 },
  { art: 'arbusto', tx: 3.7, ty: 5.6 },
  { art: 'arbusto', tx: 4.2, ty: -6.4 },
  { art: 'arbusto', tx: -5.6, ty: -3.4 },
];

/** Onde o personagem do jogador fica, junto da fogueira. */
export const CAMP_PLAYER = { tx: 2.1, ty: 0.5 };

/** Lugares dos camelos, presos na trave. Com mais camelos que lugares, só estes aparecem. */
export const CAMP_CAMELS = [
  { tx: 3.5, ty: -0.4, flip: false },
  { tx: 6.1, ty: -0.8, flip: true },
  { tx: 6.1, ty: 1.9, flip: false },
];

/** Artes sem repetição, para carregar uma vez cada. */
export const CAMP_ART = [...new Set([...CAMP_STATIONS.flatMap((s) => s.objects), ...CAMP_DECOR].map((o) => o.art))];

/** Chão da casa (tx, ty) em pixels da arte, a partir do meio do acampamento. */
export function campToScreen(tx: number, ty: number): { x: number; y: number } {
  return { x: (tx - ty) * 32, y: (tx + ty) * 16 };
}

/** Área do acampamento em pixels da arte, que precisa caber na tela. */
export const CAMP_VIEW = { width: 600, height: 340 };

/** Ampliação inteira que faz o acampamento caber na tela (nunca menor que 1). */
export function campScale(width: number, height: number): number {
  return Math.max(1, Math.floor(Math.min(width / CAMP_VIEW.width, height / CAMP_VIEW.height)));
}
