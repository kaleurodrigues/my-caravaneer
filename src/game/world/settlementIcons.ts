import type Phaser from 'phaser';
import { FACTIONS, SETTLEMENT_TYPES, type Faction, type SettlementType } from './worldMap';

/** Tamanho, na tela, do quadro dos ícones de localidade (referência; cada tipo usa ICON_TIER_SIZE). */
export const ICON_SIZE = 64;

/**
 * Tamanho na tela, em px com zoom 1, de cada tipo: quanto maior o tier, maior o ícone,
 * para o mapa já dizer de longe o tamanho do lugar.
 */
export const ICON_TIER_SIZE: Record<SettlementType, number> = {
  'vilarejo-pequeno': 60,
  'vilarejo-medio': 68,
  'vilarejo-grande': 78,
  cidade: 88,
  'forte-pequeno': 64,
  'forte-medio': 84,
};

/**
 * Zoom mínimo da câmera para cada tipo aparecer. Afastando o mapa, só cidades e
 * fortes médios ficam; aproximando, os tiers menores vão surgindo, sem se amontoar.
 */
export const ICON_MIN_ZOOM: Record<SettlementType, number> = {
  cidade: 0,
  'forte-medio': 0,
  'vilarejo-grande': 0.25,
  'forte-pequeno': 0.25,
  'vilarejo-medio': 0.5,
  'vilarejo-pequeno': 1,
};

/** Quantas imagens diferentes cada tipo tem, por facção, em public/sprites/localidades/<facção>/<tipo>-<n>.png (n a partir de 1). */
export const ICON_VARIANTS: Record<SettlementType, number> = {
  'vilarejo-pequeno': 4,
  'vilarejo-medio': 4,
  'vilarejo-grande': 4,
  cidade: 4,
  'forte-pequeno': 4,
  'forte-medio': 4,
};

/** Chave da textura de uma variante de um tipo, no estilo da facção. Sem imagem carregada, vale o ícone provisório. */
export const iconKey = (faction: Faction, type: SettlementType, variant = 0) => `localidade-${faction}-${type}-${variant}`;

export const iconPath = (faction: Faction, type: SettlementType, variant: number) =>
  `sprites/localidades/${faction}/${type}-${variant + 1}.png`;

/**
 * Variante fixa de cada localidade, tirada do id. Como não depende do tipo,
 * uma vila que cresce troca de ícone mas continua sempre na mesma "linhagem".
 */
export function iconVariant(id: string, type: SettlementType): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) % ICON_VARIANTS[type];
}

/** Todas as imagens a carregar no Boot. */
export function iconFiles(): { key: string; path: string }[] {
  return FACTIONS.flatMap((faction) =>
    SETTLEMENT_TYPES.flatMap((type) =>
      Array.from({ length: ICON_VARIANTS[type] }, (_, v) => ({
        key: iconKey(faction, type, v),
        path: iconPath(faction, type, v),
      })),
    ),
  );
}

const INK = 0x2a1a14;
const RUST = 0xc46a3a;
const RUST_DARK = 0x8c3f22;
const METAL = 0xa8a49a;
const METAL_DARK = 0x6e6a62;
const CLOTH = 0xc9b48a;
const WOOD = 0x8a5a3a;

type Box = [x: number, y: number, w: number, h: number, color: number];

/** Desenha casinhas vistas de cima, com contorno e sombra para baixo à direita. */
function boxes(g: Phaser.GameObjects.Graphics, list: Box[]): void {
  for (const [x, y, w, h] of list) {
    g.fillStyle(INK, 0.35);
    g.fillRect(x + 2, y + 2, w, h);
  }
  for (const [x, y, w, h, color] of list) {
    g.fillStyle(INK, 1);
    g.fillRect(x - 1, y - 1, w + 2, h + 2);
    g.fillStyle(color, 1);
    g.fillRect(x, y, w, h);
    g.fillStyle(0xffffff, 0.2);
    g.fillRect(x, y, w, 1);
    g.fillStyle(INK, 0.25);
    g.fillRect(x, y + h - 1, w, 1);
  }
}

function wall(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, color: number): void {
  g.lineStyle(4, INK, 1);
  g.strokeRect(x, y, w, h);
  g.lineStyle(2, color, 1);
  g.strokeRect(x, y, w, h);
}

const DRAW: Record<SettlementType, (g: Phaser.GameObjects.Graphics) => void> = {
  'vilarejo-pequeno': (g) =>
    boxes(g, [
      [16, 20, 7, 6, CLOTH],
      [25, 23, 7, 7, RUST],
    ]),
  'vilarejo-medio': (g) =>
    boxes(g, [
      [12, 16, 8, 7, CLOTH],
      [23, 14, 8, 8, RUST],
      [15, 27, 8, 7, METAL],
      [26, 26, 9, 8, CLOTH],
    ]),
  'vilarejo-grande': (g) => {
    g.lineStyle(2, WOOD, 1);
    g.strokeRect(8, 9, 32, 31);
    boxes(g, [
      [11, 12, 8, 7, CLOTH],
      [21, 11, 9, 8, RUST],
      [32, 14, 6, 7, METAL],
      [11, 23, 9, 8, RUST_DARK],
      [23, 23, 7, 7, CLOTH],
      [31, 25, 7, 9, RUST],
      [15, 33, 8, 5, METAL],
    ]);
  },
  cidade: (g) => {
    wall(g, 5, 6, 38, 36, METAL_DARK);
    boxes(g, [
      [9, 10, 9, 8, RUST],
      [20, 9, 8, 11, METAL],
      [30, 11, 9, 7, CLOTH],
      [9, 21, 7, 9, CLOTH],
      [18, 23, 11, 8, RUST_DARK],
      [31, 21, 8, 9, RUST],
      [10, 33, 9, 6, METAL],
      [22, 33, 8, 6, CLOTH],
      [32, 32, 7, 7, METAL],
    ]);
    // Torre de água no centro.
    g.fillStyle(INK, 1);
    g.fillCircle(24, 22, 4);
    g.fillStyle(0x4fa3a5, 1);
    g.fillCircle(24, 22, 3);
  },
  'forte-pequeno': (g) => {
    g.fillStyle(0xb8643a, 0.25);
    g.fillRect(14, 14, 20, 20);
    wall(g, 14, 14, 20, 20, WOOD);
    boxes(g, [
      [11, 11, 6, 6, METAL_DARK],
      [20, 20, 8, 7, CLOTH],
    ]);
  },
  'forte-medio': (g) => {
    g.fillStyle(0xb8643a, 0.25);
    g.fillRect(9, 9, 30, 30);
    wall(g, 9, 9, 30, 30, METAL_DARK);
    boxes(g, [
      [6, 6, 7, 7, METAL],
      [35, 6, 7, 7, METAL],
      [6, 35, 7, 7, METAL],
      [35, 35, 7, 7, METAL],
      [17, 16, 14, 9, RUST_DARK],
      [18, 28, 6, 6, CLOTH],
      [26, 28, 6, 6, CLOTH],
    ]);
  },
};

/** Cria os ícones provisórios (desenhados em código) das variantes que não têm imagem. */
export function ensureSettlementIcons(scene: Phaser.Scene): void {
  for (const faction of FACTIONS) for (const type of SETTLEMENT_TYPES) {
    for (let v = 0; v < ICON_VARIANTS[type]; v++) {
      const key = iconKey(faction, type, v);
      if (scene.textures.exists(key)) continue;
      const g = scene.make.graphics({}, false);
      DRAW[type](g);
      g.generateTexture(key, 48, 48);
      g.destroy();
    }
  }
}
