import data from './transportSprites.json';
import { TRANSPORTS, TRANSPORT_IDS, type TransportCount, type TransportId } from './transports';

/** Folhas dos transportes em visão isométrica, feitas no PixelLab (tools/29_transportes.py). */
interface Sheet {
  width: number;
  height: number;
  columns: number;
  /** Linha dos pés (ou das rodas), a partir do topo do quadro. */
  foot: number;
  /** Comprimento de lado, para saber onde atrelar a carroça. */
  length: number;
  /** Só as animações que já existem nas cinco direções; sem elas o transporte fica parado. */
  anims: Partial<Record<TransportAnim, { row: number; frames: number }>>;
}
export type TransportAnim = 'andando' | 'parado';

export const TRANSPORT_SHEETS = data as Record<TransportId, Sheet>;
export const transportKey = (id: TransportId): string => `transporte-${id}`;
export const transportFps: Record<TransportAnim, number> = { andando: 8, parado: 5 };

/** Direção de 0 a 7, em oitavos de volta a partir do leste, no sentido horário da tela. */
export const headingOf = (dx: number, dy: number): number => (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;

/** Linha das animações para cada direção: sul, sudeste, leste, nordeste e norte; o oeste é o leste espelhado. */
const ROWS = [2, 1, 0, 1, 2, 3, 4, 3];

/** Quadro da folha para uma direção; `frame` conta os quadros da animação. */
export function transportFrame(id: TransportId, heading: number, anim?: TransportAnim, frame = 0): { frame: number; flip: boolean } {
  const sheet = TRANSPORT_SHEETS[id];
  const a = anim && sheet.anims[anim];
  if (!a) return { frame: heading, flip: false };
  return { frame: (a.row + ROWS[heading]) * sheet.columns + (frame % a.frames), flip: heading >= 3 && heading <= 5 };
}

/** Quem aparece no mapa pela caravana: o veículo ou o animal que mais carrega, com a maior carroça. */
export function leadTransport(counts: TransportCount): { lead: TransportId; cart?: TransportId } | null {
  const best = (kind: string) =>
    TRANSPORT_IDS.filter((id) => TRANSPORTS[id].kind === kind && (counts[id] ?? 0) > 0).sort((a, b) => TRANSPORTS[b].load - TRANSPORTS[a].load)[0];
  const vehicle = best('vehicle');
  if (vehicle) return { lead: vehicle };
  const animal = best('animal');
  return animal ? { lead: animal, cart: best('cart') } : null;
}
