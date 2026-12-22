import { carryLimit, type MemberStats } from '../characters/stats';
import type { SupplyKey, Supplies } from '../world/supplies';
import { equipmentWeight, itemById, type CargoItems } from './items';

/**
 * Peso da carga da caravana e quanto ela aguenta. O que cada membro veste não conta aqui:
 * sai da carga pessoal dele, e só a sobra ajuda a levar a carga.
 */

/** Peso de uma unidade de cada suprimento, em kg. */
export const SUPPLY_WEIGHT: Supplies = { food: 1, water: 1, hay: 1, medicine: 0.1, fuel: 0.75, electricity: 6 };

/** Quanto cada tipo de transporte carrega, em kg. Um tipo novo entra aqui. */
export const TRANSPORTS = {
  camelo: { label: 'Camelos', load: 160 },
} as const;
export type TransportId = keyof typeof TRANSPORTS;
export type TransportCount = Partial<Record<TransportId, number>>;

export function cargoWeight(supplies: Supplies, items: CargoItems): number {
  const food = (Object.keys(SUPPLY_WEIGHT) as SupplyKey[]).reduce((sum, k) => sum + supplies[k] * SUPPLY_WEIGHT[k], 0);
  return Object.entries(items).reduce((sum, [id, n]) => sum + (itemById(id)?.weight ?? 0) * n, food);
}

/** Sobra da carga pessoal dos membros, em kg. */
export const membersLoad = (members: readonly MemberStats[]): number =>
  members.reduce((sum, m) => sum + Math.max(0, carryLimit(m) - equipmentWeight(m.equipment ?? {})), 0);

export const transportsLoad = (counts: TransportCount): number =>
  (Object.keys(counts) as TransportId[]).reduce((sum, id) => sum + (counts[id] ?? 0) * TRANSPORTS[id].load, 0);

export const cargoLimit = (members: readonly MemberStats[], transports: TransportCount): number => membersLoad(members) + transportsLoad(transports);
