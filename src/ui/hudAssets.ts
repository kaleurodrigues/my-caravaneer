import type { CSSProperties } from 'react';

/** Peças de interface (pixel art do PixelLab) em public/sprites/hud. */
export const HUD_PATH = `${import.meta.env.BASE_URL}sprites/hud/`;

/**
 * Variáveis CSS com as imagens da chapa e do botão. Ficam no elemento raiz do app
 * (e não no CSS) para o caminho respeitar a base do Vite, que pode ser uma subpasta.
 */
export const hudVars = {
  '--hud-placa': `url(${HUD_PATH}placa.png)`,
  '--hud-botao': `url(${import.meta.env.BASE_URL}sprites/loja/filtro.png)`,
  // Peças da tela de loja (public/sprites/loja).
  ...Object.fromEntries(
    ['cesta', 'filtro', 'grade', 'item', 'luz-acesa', 'luz-apagada', 'negociar', 'painel', 'quadro', 'saldo', 'titulo'].map((name) => [
      `--loja-${name}`,
      `url(${import.meta.env.BASE_URL}sprites/loja/${name}.png)`,
    ]),
  ),
} as CSSProperties;
