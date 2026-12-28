import { useEffect, useRef, useState } from 'react';
import { CharacterSprites, sharedCharacterSprites, type Direction8 } from '../game/characters/sprites';
import type { PlayerData } from '../save/saveManager';

/** Retrato: só a cabeça e os ombros. */
export const FACE = { w: 26, h: 24, foot: 61 };

/** As folhas dos personagens, ou null enquanto carregam. */
export function useCharacterSprites(): CharacterSprites | null {
  const [sprites, setSprites] = useState<CharacterSprites | null>(null);
  useEffect(() => {
    let alive = true;
    sharedCharacterSprites()
      .then((s) => alive && setSprites(s))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return sprites;
}

/** Quadros por segundo da respiração, como no acampamento. */
const BREATH_FPS = 6;

/** Desenha o membro num canvas de pixels da arte (o CSS amplia); com `breathing`, na animação de parado. */
export function Figure({ sprites, member, view, dir, className, breathing = false }: {
  sprites: CharacterSprites | null;
  member: Pick<PlayerData, 'appearance' | 'equipment'>;
  view: { w: number; h: number; foot: number };
  dir: Direction8;
  className: string;
  breathing?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Sem lista de dependências: vestir muda o membro no lugar, e a tela só refaz isto quando algo muda.
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx || !sprites) return;
    const paint = () => {
      const frame = breathing ? Math.floor((performance.now() / 1000) * BREATH_FPS) : 0;
      ctx.clearRect(0, 0, view.w, view.h);
      sprites.draw(ctx, member.appearance, sprites.pose(member.appearance.body, 'parado', member.equipment), dir, frame, view.w / 2, view.foot, 1, member.equipment);
    };
    paint();
    if (!breathing) return;
    const timer = setInterval(paint, 1000 / BREATH_FPS);
    return () => clearInterval(timer);
  });
  return <canvas ref={ref} className={className} width={view.w} height={view.h} aria-hidden />;
}
