import { itemById, wearable } from '../game/items/items';

/** Ícones de 40 pontos, ampliados: os de vestir, tirados do boneco (tools/10_itens.py). Os outros têm 72. */
export const isSmallArt = (id: string): boolean => {
  const item = itemById(id);
  return !!item && wearable(item);
};

/** Desenho de um produto da carga ou da loja; sem nada, para as armaduras, que ainda não têm arte. */
export function productArt(id: string): string | undefined {
  const item = itemById(id);
  if (item?.kind === 'armadura' && !item.worn) return undefined;
  return `${import.meta.env.BASE_URL}sprites/itens/${id}.png`;
}
