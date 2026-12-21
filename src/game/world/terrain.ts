/** Tipos de terreno do mapa-múndi. O número é o que fica guardado na grade. */
export const Terrain = {
  Areia: 0,
  Dunas: 1,
  Pedregal: 2,
  Salina: 3,
  Cerrado: 4,
  Serra: 5,
  Montanha: 6,
  Lago: 7,
  Oasis: 8,
  Ruinas: 9,
} as const;
export type Terrain = (typeof Terrain)[keyof typeof Terrain];

export interface TerrainInfo {
  name: string;
  /** Multiplicador da velocidade da caravana; 0 = intransitável. */
  speed: number;
  /** Tons do mais claro para o mais escuro, dentro da paleta do guia de estilo. */
  tones: number[];
}

export const TERRAINS: Record<Terrain, TerrainInfo> = {
  [Terrain.Areia]: { name: 'Areia', speed: 1, tones: [0xf2d29b, 0xe3b77a, 0xd9a86c, 0xc99558] },
  [Terrain.Dunas]: { name: 'Dunas', speed: 0.55, tones: [0xf2d29b, 0xe6bd80, 0xd9a86c, 0xb8643a] },
  [Terrain.Pedregal]: { name: 'Pedregal', speed: 1.15, tones: [0xc99558, 0xb07a4e, 0x8a5a3a, 0x6b4430] },
  [Terrain.Salina]: { name: 'Salina', speed: 1.3, tones: [0xf4ecd8, 0xe8dcc0, 0xd6c8a6, 0xc9b48a] },
  [Terrain.Cerrado]: { name: 'Cerrado', speed: 0.85, tones: [0xd9a86c, 0xc9b48a, 0x7d8a6a, 0x4f5c55] },
  [Terrain.Serra]: { name: 'Serra', speed: 0.45, tones: [0xb8643a, 0xa85a34, 0x8a4128, 0x5e2a1c] },
  [Terrain.Montanha]: { name: 'Montanha', speed: 0, tones: [0x8a4128, 0x5e2a1c, 0x452219, 0x2a1a14] },
  [Terrain.Lago]: { name: 'Lago', speed: 0, tones: [0x4fa3a5, 0x3f8a8c, 0x2f6b6e, 0x24575a] },
  [Terrain.Oasis]: { name: 'Oásis', speed: 0.9, tones: [0xc9b48a, 0x7d8a6a, 0x5e6e5a, 0x4f5c55] },
  [Terrain.Ruinas]: { name: 'Ruínas', speed: 0.7, tones: [0xd9a86c, 0xa8a49a, 0x6e6a62, 0x3c3a36] },
};

/** Velocidade nas estradas, que valem mais que qualquer terreno. */
export const ROAD_SPEED = 1.5;

/** Quilômetros por casa da grade. */
export const TILE_KM = 2;
/** Velocidade da caravana em terreno normal (areia), em km/h. */
export const BASE_KMH = 4;
