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
  // Parede de chapas atrás de todos os menus (tools/22_fundo_chapas.py).
  '--fundo-chapas': `url(${import.meta.env.BASE_URL}sprites/loja/fundo.png)`,
  // Fundo dos cards (tools/25_fundo_cards.py).
  '--fundo-card': `url(${import.meta.env.BASE_URL}sprites/loja/card.png)`,
  // Chapa dos botões (tools/23_chapa_botoes.py).
  ...Object.fromEntries(['miolo', 'grande', 'pequeno'].map((name) => [`--botao-${name}`, `url(${import.meta.env.BASE_URL}sprites/loja/botao-${name}.png)`])),
  // Peças da tela de loja (public/sprites/loja).
  ...Object.fromEntries(
    ['cesta', 'filtro', 'grade', 'item', 'luz-acesa', 'luz-apagada', 'negociar', 'painel', 'quadro', 'saldo', 'titulo'].map((name) => [
      `--loja-${name}`,
      `url(${import.meta.env.BASE_URL}sprites/loja/${name}.png)`,
    ]),
  ),
} as CSSProperties;

/** Imagens dos painéis do menu inicial. Ficam guardadas aqui para o navegador não descartar. */
let preloaded: HTMLImageElement[] = [];
/** Baixa a moldura e os ícones dos painéis antes de abrir um, para nada aparecer depois do painel. */
export function preloadPanels(): void {
  if (preloaded.length) return;
  preloaded = [
    import.meta.env.BASE_URL + 'sprites/loja/painel.png',
    import.meta.env.BASE_URL + 'sprites/loja/fundo.png',
    import.meta.env.BASE_URL + 'sprites/loja/card.png',
    ...['miolo', 'grande', 'pequeno'].map((name) => `${import.meta.env.BASE_URL}sprites/loja/botao-${name}.png`),
    ...['placa', 'atributo-vigor', 'atributo-reflexos', 'atributo-pontaria', 'atributo-astucia'].map((name) => HUD_PATH + name + '.png'),
  ].map((src) => Object.assign(new Image(), { src }));
}
