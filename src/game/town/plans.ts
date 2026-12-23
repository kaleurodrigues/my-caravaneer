/**
 * O que faz cada localidade ser diferente das outras: o traçado das ruas, os marcos (um lago, um
 * silo, um barco encalhado...), o contorno da muralha e a planta do forte. Os marcos seguem o nome.
 */

/** Marcos e o espaço que ocupam no chão: metade de cada lado, em casas (arte em tools/13_cidades.py). */
export const MARKS = {
  poco: [0.3, 0.3],
  lagoa: [1.4, 1.1],
  horta: [0.85, 0.65],
  curral: [0.95, 0.75],
  ruina: [0.75, 0.6],
  rochas: [1.2, 0.85],
  caixa: [0.4, 0.4],
  moinho: [0.45, 0.45],
  farol: [0.4, 0.4],
  silo: [0.8, 0.4],
  sucata: [0.95, 0.6],
  caminhao: [0.85, 0.35],
  onibus: [0.95, 0.35],
  fogueira: [0.6, 0.6],
  carcaca: [1, 0.45],
  forno: [0.8, 0.6],
  cisterna: [0.8, 0.75],
  cactos: [0.7, 0.55],
  represa: [1.4, 0.8],
  torta: [0.6, 0.35],
  conteiner: [0.85, 0.5],
  barco: [1.1, 0.4],
  porteira: [0.9, 0.15],
  posto: [0.8, 0.5],
} as const;
export type Mark = keyof typeof MARKS;

/**
 * Traçados: praça no meio; uma rua comprida; duas ruas em cruz; um anel em volta do marco; casas só
 * de um lado, abertas para o deserto; três bairros separados; casas espalhadas.
 */
export const STREETS = ['praca', 'rua', 'cruz', 'anel', 'leque', 'bairros', 'espalhado'] as const;
export type Streets = (typeof STREETS)[number];

export interface TownPlan {
  streets: Streets;
  marks: Mark[];
  /** Vira o traçado para o outro lado (troca os eixos). */
  turned?: boolean;
  /** Contorno da muralha, quando a localidade é uma cidade. */
  wall?: 0 | 1 | 2;
}

export const TOWN_PLANS: Record<string, TownPlan> = {
  // Nômades do Vento
  'Poço Velho': { streets: 'praca', marks: ['poco', 'horta'] },
  Chapada: { streets: 'leque', marks: ['rochas', 'fogueira'] },
  'Curral Velho': { streets: 'rua', marks: ['curral', 'curral', 'poco'], wall: 0 },
  Cacimba: { streets: 'anel', marks: ['lagoa'] },
  Poeirão: { streets: 'espalhado', marks: ['moinho', 'curral'], turned: true },
  Garra: { streets: 'leque', marks: ['cactos'], turned: true },
  Carcaça: { streets: 'anel', marks: ['carcaca'] },
  Tapera: { streets: 'espalhado', marks: ['ruina', 'poco'] },
  // Xerifes
  'Porto Areia': { streets: 'leque', marks: ['barco', 'poco'], wall: 1 },
  Tanque: { streets: 'anel', marks: ['caixa', 'horta'] },
  'Posto Zero': { streets: 'rua', marks: ['posto', 'caminhao'], turned: true },
  'Bomba d’Água': { streets: 'cruz', marks: ['moinho', 'horta'] },
  'Morro Quebrado': { streets: 'bairros', marks: ['rochas', 'poco'] },
  'Cerca Torta': { streets: 'praca', marks: ['curral'] },
  'Caminhão Velho': { streets: 'rua', marks: ['caminhao'] },
  Cisterna: { streets: 'anel', marks: ['cisterna'], turned: true },
  // Aguadeiros
  Ventania: { streets: 'praca', marks: ['moinho', 'moinho', 'moinho'], wall: 2 },
  'Ponto Final': { streets: 'rua', marks: ['onibus', 'poco'] },
  Fornalha: { streets: 'bairros', marks: ['forno', 'forno'], turned: true },
  Garrafal: { streets: 'cruz', marks: ['horta', 'cisterna'], turned: true },
  Grota: { streets: 'leque', marks: ['lagoa', 'rochas'] },
  'Torre Torta': { streets: 'praca', marks: ['torta'], turned: true },
  'Areal Alto': { streets: 'espalhado', marks: ['cactos', 'fogueira'] },
  Redemoinho: { streets: 'anel', marks: ['moinho'] },
  // Sucateiros
  'Arraial do Cobre': { streets: 'bairros', marks: ['forno', 'sucata'], wall: 1 },
  'Silo Velho': { streets: 'cruz', marks: ['silo', 'poco'] },
  Cumeeira: { streets: 'rua', marks: ['sucata', 'caixa'], turned: true },
  Bica: { streets: 'leque', marks: ['caixa', 'horta'] },
  Brasa: { streets: 'anel', marks: ['fogueira', 'forno'] },
  Barranco: { streets: 'leque', marks: ['rochas'], turned: true },
  'Xique-Xique': { streets: 'espalhado', marks: ['cactos', 'cactos'], turned: true },
  Porteira: { streets: 'rua', marks: ['porteira'] },
  // Legião Cinza
  Caixote: { streets: 'cruz', marks: ['conteiner', 'conteiner', 'caixa'], turned: true, wall: 2 },
  'Sol Quente': { streets: 'praca', marks: ['fogueira', 'cactos'] },
  'Sete Poços': { streets: 'bairros', marks: ['poco', 'poco', 'poco', 'poco', 'poco', 'poco', 'poco'] },
  Ladeira: { streets: 'rua', marks: ['ruina', 'poco'], turned: true },
  'Ribeira Morta': { streets: 'leque', marks: ['barco', 'carcaca'] },
  'Pó de Ferro': { streets: 'espalhado', marks: ['sucata'] },
  'Farol Cego': { streets: 'praca', marks: ['farol'] },
  Represa: { streets: 'leque', marks: ['represa'], turned: true },
};

export interface FortPlan {
  /** Canto ou meio do pátio onde fica a torre central, de -1 a 1 em cada eixo. */
  tower: [number, number];
  /** Quartéis em fila num sentido, no outro ou encostados nos dois muros de trás. */
  rows: 'x' | 'y' | 'cantos';
  marks: Mark[];
  /** Portão no lado direito em vez do esquerdo. */
  turned?: boolean;
}

export const FORT_PLANS: Record<string, FortPlan> = {
  'Forte Pedra Negra': { tower: [-1, -1], rows: 'cantos', marks: ['poco'] },
  'Forte Portão': { tower: [0, -1], rows: 'y', marks: ['porteira'] },
  'Forte Brasa Fria': { tower: [1, -1], rows: 'y', marks: ['fogueira', 'poco'] },
  'Forte Vigia': { tower: [-1, 0], rows: 'x', marks: ['poco'], turned: true },
  'Forte do Corvo': { tower: [0, 0], rows: 'cantos', marks: ['cisterna'], turned: true },
  'Forte do Passo': { tower: [1, -1], rows: 'y', marks: ['poco'] },
  'Forte Sentinela': { tower: [-1, 1], rows: 'x', marks: ['caixa', 'sucata'], turned: true },
  'Forte Torre Alta': { tower: [0, 0], rows: 'cantos', marks: ['caixa'] },
  'Forte Tranca': { tower: [0, -1], rows: 'x', marks: ['conteiner'] },
  'Forte Lua Seca': { tower: [-1, 1], rows: 'x', marks: ['cisterna'], turned: true },
};
