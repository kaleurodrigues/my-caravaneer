import { carryLimit, type MemberStats } from '../characters/stats';
import type { SupplyKey, Supplies } from '../world/supplies';
import { foodWeight, type FoodStock } from './foods';
import { goodsWeight, type GoodStock } from './goods';
import { equipmentWeight, itemById, type CargoItems } from './items';
import { transportsLoad, type TransportCount } from './transports';

/**
 * Peso da carga da caravana e quanto ela aguenta. O que cada membro veste não conta aqui:
 * sai da carga pessoal dele, e só a sobra ajuda a levar a carga.
 */

/** Suprimentos que ficam na carga por conta própria; a comida é contada por alimento. */
export type StockKey = Exclude<SupplyKey, 'food'>;

/** Quanto do suprimento vem em cada unidade da carga: fardo de feno de 10 kg, água por litro. */
export const SUPPLY_UNIT: Record<StockKey, number> = { water: 1, hay: 10, medicine: 1, fuel: 1, electricity: 1 };
/** Peso de uma unidade da carga, em kg (a eletricidade é o peso das baterias por kWh). */
export const SUPPLY_WEIGHT: Record<StockKey, number> = { water: 1, hay: 10, medicine: 0.001, fuel: 0.8, electricity: 6 };

/** Unidades inteiras na carga; a que já começou a ser gasta ainda conta e pesa como uma. */
export const supplyUnits = (key: StockKey, amount: number): number => Math.ceil(amount / SUPPLY_UNIT[key] - 1e-9);

export function cargoWeight(supplies: Supplies, foods: FoodStock, items: CargoItems, goods: GoodStock = {}): number {
  const stock = (Object.keys(SUPPLY_WEIGHT) as StockKey[]).reduce((sum, k) => sum + supplyUnits(k, supplies[k]) * SUPPLY_WEIGHT[k], foodWeight(foods) + goodsWeight(goods));
  return Object.entries(items).reduce((sum, [id, n]) => sum + (itemById(id)?.weight ?? 0) * n, stock);
}

/** Sobra da carga pessoal dos membros, em kg. */
export const membersLoad = (members: readonly MemberStats[]): number =>
  members.reduce((sum, m) => sum + Math.max(0, carryLimit(m) - equipmentWeight(m.equipment ?? {})), 0);

export const cargoLimit = (members: readonly MemberStats[], transports: TransportCount, fuelled = true): number =>
  membersLoad(members) + transportsLoad(transports, fuelled);

/** Peso acima do limite com que a caravana ainda anda (0,5 = 50%). */
export const MAX_OVERLOAD = 0.5;
/** Quanto da velocidade normal sobra com esse peso: 10% a menos a cada 10% acima do limite; 0 é parada. */
export function paceWith(weight: number, limit: number): number {
  const over = limit > 0 ? weight / limit - 1 : weight > 0 ? Infinity : 0;
  if (over > MAX_OVERLOAD + 1e-9) return 0;
  return Math.min(1, 1 - over);
}
