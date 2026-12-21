/** Limites de tamanho da caravana, definidos pelo desenho do jogo. */

/** Máximo de membros, contando o jogador. */
export const MAX_MEMBERS = 30;
/** Quantos membros dormem em cada barraca. */
export const MEMBERS_PER_TENT = 5;
/** Máximo de transportes, somando animais e veículos de todo tipo. */
export const MAX_TRANSPORTS = 10;

/** Barracas necessárias para abrigar os membros. */
export function tentsFor(members: number): number {
  return Math.ceil(Math.min(Math.max(members, 1), MAX_MEMBERS) / MEMBERS_PER_TENT);
}
