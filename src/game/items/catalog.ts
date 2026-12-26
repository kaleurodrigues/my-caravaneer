import type { Item } from './items';

/**
 * Itens do Caravaneer 2, as armaduras ainda sem desenho no boneco (https://caravaneer2.fandom.com/wiki/Weapons e as páginas de
 * munição, armadura, acessórios, recipientes, aparelhos, primeiros socorros, ferramentas e diversos).
 * Pesos e números de combate são os de lá. O preço das armas é um décimo do de lá e o dos acessórios e
 * geradores, um centésimo; o resto a wiki não traz, e é nosso: tudo ponto de partida do balanceamento.
 * Ficaram de fora os itens de missão e os de personagens do original.
 */

type Stats = Record<string, number | string>;
const tenth = (price: number) => Math.max(1, Math.round(price / 10));

/** Calibres: ligam cada arma à munição que ela usa. */
export const CALIBERS = {
  virote: 'Virote de besta',
  '9mm': '9mm Parabellum',
  '357': '.357 Magnum',
  '500': '.500 S&W Magnum',
  '5.7': 'FN 5,7x28mm',
  '7.62x54r': '7,62x54mmR',
  '30-06': '.30-06 Springfield',
  '303': '.303 British',
  '5.56': '5,56 NATO',
  '7.62x39': '7,62x39mm',
  '7.62x51': '7,62x51mm NATO',
  '7.92': '7,92x57mm Mauser',
  '50': '.50 BMG',
  '12': 'Calibre 12',
  m6: 'Míssil M6',
  '40mm': 'Granada 40x46mm',
  chama: 'Combustível de lança-chamas',
} as const;
export type Caliber = keyof typeof CALIBERS;

const MELEE_TEXT: Record<string, string> = {
  Porrete: 'Arma de contusão.',
  Corte: 'Arma de corte pesada.',
  Faca: 'Faca de combate.',
  'Soco-inglês': 'Para a luta desarmada.',
  Espada: 'Espada.',
};
/** O desenho da arma nas mãos (tools/43). Falta fazer o da mulher. */
const inHands = (option: string): Item['worn'] => ({ layer: 'maos', option, bodies: ['masculino'] });

/** Arma branca: tipo, peso, dano, quanto anula da armadura, chance de ferida aberta e o preço no original. */
const melee = (id: string, name: string, type: string, weight: number, damage: number, pierce: number, wound: number, price: number, tool: Stats = {}, more: Partial<Item> = {}): Item => ({
  id,
  name,
  kind: 'arma-branca',
  slot: 'maos',
  worn: inHands(id),
  weight,
  price: tenth(price),
  description: MELEE_TEXT[type],
  stats: { Tipo: type, Dano: damage, 'Anula da armadura': pierce, 'Ferida aberta': wound, ...tool },
  ...more,
});

/** Arma de longe: tipo, calibre, tiros por carga, precisão, velocidade do disparo, peso e preço daqui. */
const gun = (id: string, name: string, type: string, ammo: Caliber, capacity: number, accuracy: number, velocity: number | null, weight: number, price: number, more: Partial<Item> = {}): Item => ({
  id,
  name,
  kind: 'arma-distancia',
  slot: 'maos',
  worn: inHands(id),
  weight,
  price,
  ammo,
  description: `${type}.`,
  stats: { Tipo: type, Munição: CALIBERS[ammo], Capacidade: capacity, Precisão: accuracy, ...(velocity === null ? {} : { Velocidade: velocity }) },
  ...more,
});

/** Munição: calibre, variante, peso de uma, dano aproximado, perfuração de armadura e preço de uma. */
const round = (id: string, caliber: Caliber, variant: string, weight: number, damage: number, pierce: number, price: number, more: Partial<Item> = {}): Item => ({
  id,
  name: variant ? `${CALIBERS[caliber]} ${variant}` : CALIBERS[caliber],
  kind: 'municao',
  weight,
  price,
  caliber,
  description: 'Munição.',
  stats: { 'Dano aproximado': damage, 'Perfuração de armadura': pierce },
  ...more,
});
const shell = (id: string, variant: string, weight: number, damage: number, pellets: number, price: number): Item => ({
  ...round(id, '12', variant, weight, damage, pellets === 1 ? 0.9 : 0.8, price),
  description: 'Cartucho de espingarda.',
  stats: { 'Dano aproximado': damage, 'Perfuração de armadura': pellets === 1 ? 0.9 : 0.8, Balins: pellets },
});
const rocket = (id: string, caliber: Caliber, variant: string, weight: number, power: number, personnel: number | null, price: number): Item => ({
  ...round(id, caliber, variant, weight, 0, 0, price),
  description: 'Explosivo de lançador.',
  stats: { 'Força da explosão': power, ...(personnel === null ? {} : { 'Efeito contra pessoas': personnel }) },
});

const armor = (id: string, name: string, slot: 'tronco' | 'cabeca', weight: number, damage: number, fire: number, blast: number, price: number, description: string): Item => ({
  id,
  name,
  kind: 'armadura',
  slot,
  weight,
  price,
  description,
  stats: { 'Resistência a dano': damage, 'Resistência a fogo': fire, 'Resistência a explosão': blast },
});

const plain = (kind: Item['kind'], id: string, name: string, weight: number, price: number, level: number, description: string, stats: Stats = {}): Item => ({ id, name, kind, weight, price, level, description, stats });

const MELEE: Item[] = [
  melee('cano', 'Cano', 'Porrete', 1.2, 9, 5, 2, 25),
  melee('pe-de-cabra', 'Pé de cabra', 'Porrete', 2.5, 11, 8, 3, 36),
  melee('martelo', 'Martelo', 'Porrete', 2, 11, 10, 3, 49, { Mecânica: 15 }),
  melee('taco', 'Taco de beisebol', 'Porrete', 1.3, 13, 15, 3, 81),
  melee('maca-osso', 'Maça de osso', 'Porrete', 2.5, 17, 25, 10, 361),
  melee('maca-medieval', 'Maça medieval', 'Porrete', 2.3, 15, 20, 5, 262),
  melee('maca-espinhos', 'Maça de espinhos', 'Porrete', 2.6, 20, 15, 20, 576),
  melee('porrete-grande', 'Porrete grande', 'Porrete', 4, 25, 35, 5, 900),
  melee('marreta', 'Marreta', 'Porrete', 8.2, 25, 40, 3, 1444, { Mecânica: 10 }),
  melee('cutelo', 'Cutelo', 'Corte', 0.8, 18, 0, 40, 144),
  melee('facao', 'Facão', 'Corte', 1.1, 20, 0, 30, 256, { Coleta: 20 }),
  melee('machadinha', 'Machadinha', 'Corte', 1.9, 25, 10, 30, 400),
  melee('machado-bombeiro', 'Machado de bombeiro', 'Corte', 6.3, 35, 25, 50, 1600),
  melee('machadinha-ritual', 'Machadinha ritual', 'Corte', 1.9, 20, 10, 30, 800, {}, { rare: true }),
  melee('faca-pequena', 'Faca pequena', 'Faca', 0.2, 10, 1, 20, 75, { Medicina: 5, Veterinária: 5, Mecânica: 1 }),
  melee('faca-grande', 'Faca grande', 'Faca', 0.4, 12, 0, 20, 90, { Medicina: 5, Veterinária: 5, Mecânica: 1 }),
  melee('soco-ingles', 'Soco-inglês', 'Soco-inglês', 0.3, 20, 2, 10, 40),
  melee('cimitarra', 'Cimitarra', 'Espada', 1.2, 35, 0, 55, 3600),
  melee('dao', 'Dao', 'Espada', 1.1, 35, 5, 55, 3721),
  melee('espada-longa', 'Espada longa', 'Espada', 1.4, 38, 10, 50, 5184),
  melee('katana', 'Katana', 'Espada', 1, 40, 0, 60, 5776),
];

const RANGED: Item[] = [
  gun('besta-de-mao', 'Besta de mão', 'Besta', 'virote', 1, 5, 60, 1.5, 90),
  gun('besta', 'Besta', 'Besta', 'virote', 1, 7, 75, 3, 230),
  gun('besta-de-precisao', 'Besta de precisão', 'Besta', 'virote', 1, 9, 150, 3, 800, { rare: true }),
  gun('luger-p08', 'Luger P08', 'Pistola semiautomática', '9mm', 8, 5, 100, 0.871, 350),
  gun('glock-17', 'Glock 17', 'Pistola semiautomática', '9mm', 17, 6, 105, 0.625, 550),
  gun('colt-python', 'Colt Python', 'Revólver', '357', 6, 6, 100, 1.25, 2300),
  gun('sw-500', 'S&W Model 500', 'Revólver', '500', 5, 5, 100, 1.59, 4000, { rare: true }),
  gun('izh-18', 'IZH 18', 'Espingarda de um cano', '12', 1, 4, 110, 2.8, 1000),
  gun('cano-serrado', 'Espingarda de cano serrado', 'Espingarda de dois canos', '12', 2, 3, 90, 2.2, 640),
  gun('winchester-21', 'Winchester Model 21', 'Espingarda de dois canos', '12', 2, 4, 100, 2.863, 1200),
  gun('remington-870', 'Remington 870', 'Espingarda de repetição', '12', 5, 4, 95, 3.3, 2500),
  gun('aa-12', 'AA-12', 'Espingarda automática', '12', 20, 4, 100, 5.2, 9000, { rare: true }),
  gun('mosin-nagant', 'Mosin-Nagant', 'Rifle de ferrolho', '7.62x54r', 5, 11, 105, 4, 750),
  gun('smle', 'SMLE', 'Rifle de ferrolho', '303', 10, 11, 104, 4, 850),
  gun('steyr-hs50', 'Steyr HS .50', 'Rifle de ferrolho', '50', 1, 11, 101, 12.4, 20000, { rare: true }),
  gun('m1-garand', 'M1 Garand', 'Rifle semiautomático', '30-06', 8, 10, 103, 4.31, 1000),
  gun('m21', 'M21', 'Rifle semiautomático', '7.62x51', 20, 13, 104, 5.24, 60000),
  gun('dragunov', 'Dragunov', 'Rifle de precisão', '7.62x54r', 10, 13, 105, 4.3, 30000, { rare: true }),
  gun('akm', 'AKM', 'Fuzil de assalto', '7.62x39', 30, 7, 100, 3.1, 3000),
  gun('m16', 'M16', 'Fuzil de assalto', '5.56', 30, 8, 101, 3.26, 4000),
  gun('fn-fal', 'FN FAL', 'Fuzil de assalto', '7.62x51', 30, 8, 100, 4.3, 6000, { rare: true }),
  gun('uzi', 'Uzi', 'Submetralhadora', '9mm', 32, 3, 102, 3.5, 922),
  gun('fn-p90', 'FN P90', 'Submetralhadora avançada', '5.7', 50, 5, 103, 2.6, 5400),
  gun('mg-42', 'MG 42', 'Metralhadora', '7.92', 250, 5, 100, 11.57, 15000),
  gun('m-134', 'M-134', 'Metralhadora avançada', '7.62x51', 1500, 5, 100, 38.56, 75000),
  gun('m1-bazooka', 'M1 Bazooka', 'Lança-foguetes', 'm6', 1, 6, 75, 5.9, 4500),
  gun('m32-mgl', 'M32 MGL', 'Lança-granadas', '40mm', 6, 7, 75, 5.9, 70000),
  gun('lanca-chamas', 'Lança-chamas', 'Lança-chamas', 'chama', 200, 5, null, 7, 2340),
  {
    id: 'coquetel-molotov',
    name: 'Coquetel molotov',
    kind: 'explosivo',
    slot: 'maos',
    worn: inHands('coquetel-molotov'),
    weight: 0.8,
    price: 50,
    description: 'Garrafa incendiária de arremesso.',
    stats: { 'Força da explosão': 25, 'Efeito contra pessoas': 0, Espera: 'explode ao bater' },
  },
  { id: 'm67', name: 'Granada M67', kind: 'explosivo', slot: 'maos', worn: inHands('m67'), weight: 0.4, price: 1400, description: 'Granada de mão.', stats: { 'Força da explosão': 35, 'Efeito contra pessoas': 15, Espera: 3 } },
];

const AMMO: Item[] = [
  round('virote', 'virote', '', 0.05, 6, 0.9, 1),
  round('9mm-lrn', '9mm', 'LRN', 0.012, 20, 0.9, 1.5),
  round('9mm-fmj', '9mm', 'FMJ', 0.012, 20, 1, 2),
  round('9mm-jhp', '9mm', 'JHP', 0.012, 27, 0.8, 2.5),
  round('357-jhp', '357', 'JHP', 0.016, 29, 0.8, 4),
  round('357-wfngc', '357', 'WFNGC', 0.02, 26, 0.9, 4),
  round('500-jhp', '500', 'JHP', 0.03, 35, 0.8, 8, { rare: true }),
  round('500-dpx', '500', 'DPX', 0.035, 26, 1.1, 8, { rare: true }),
  round('5.7-ap', '5.7', 'AP', 0.006, 10, 1.6, 5),
  round('5.7-jhp', '5.7', 'JHP', 0.006, 15, 1.1, 4),
  round('7.62x54r-hpbt', '7.62x54r', 'HPBT', 0.024, 41, 0.8, 4),
  round('7.62x54r-fmj', '7.62x54r', 'FMJ', 0.024, 28, 1.1, 3),
  round('7.62x54r-ap', '7.62x54r', 'AP', 0.022, 20, 1.5, 5),
  round('7.62x54r-uranio', '7.62x54r', 'de urânio', 0.022, 28, 2.7, 20),
  round('30-06-btsp', '30-06', 'BTSP', 0.027, 27, 1, 3),
  round('30-06-ap', '30-06', 'AP M2', 0.027, 19, 2, 5),
  round('30-06-uranio', '30-06', 'de urânio', 0.029, 28, 2.7, 20),
  round('303-fmj', '303', 'FMJ', 0.025, 22, 1.1, 3),
  round('303-hpbt', '303', 'HPBT', 0.025, 40, 0.8, 4),
  round('303-uranio', '303', 'de urânio', 0.027, 40, 2.7, 20, { rare: true }),
  round('5.56-fmjbt', '5.56', 'FMJBT', 0.012, 15, 1.1, 3),
  round('5.56-hpbt', '5.56', 'HPBT', 0.013, 20, 0.8, 3.5),
  round('7.62x39-fmj', '7.62x39', 'FMJ', 0.016, 26, 1.1, 2.5),
  round('7.62x39-m43', '7.62x39', 'M43', 0.016, 23, 1.4, 3.5),
  round('7.62x39-uranio', '7.62x39', 'de urânio', 0.018, 29, 2.7, 18),
  round('7.62x51-fmj', '7.62x51', 'M80 FMJ', 0.023, 27, 1, 4),
  round('7.62x51-bthp', '7.62x51', 'M118 BTHP', 0.024, 38, 0.8, 5),
  round('7.62x51-uranio', '7.62x51', 'de urânio', 0.024, 27, 2.7, 22),
  round('7.92-rws', '7.92', 'RWS ID', 0.031, 29, 1, 4),
  round('7.92-uranio', '7.92', 'de urânio', 0.032, 29, 2.7, 22),
  round('50-ball', '50', 'Ball', 0.117, 51, 2, 15, { rare: true }),
  round('50-heiap', '50', 'HEIAP', 0.119, 77, 2.3, 40, { rare: true }),
  round('50-slap', '50', 'SLAP', 0.098, 38, 2.5, 30, { rare: true }),
  round('50-ap', '50', 'perfurante', 0.12, 34, 2, 20, { rare: true }),
  round('50-uranio', '50', 'de urânio', 0.125, 43, 2.7, 60, { rare: true }),
  shell('12-4-buck', '4 Buck', 0.016, 44, 27, 2),
  shell('12-1-buck', '1 Buck', 0.017, 73, 16, 2.5),
  shell('12-00-buck', '00 Buck', 0.019, 112, 9, 3),
  shell('12-0000-buck', '0000 Buck', 0.021, 119, 6, 3.5),
  shell('12-balote', 'balote', 0.05, 60, 1, 3),
  rocket('m6-he', 'm6', 'HE', 2, 50, null, 300),
  rocket('40mm-m381', '40mm', 'M381', 1.2, 40, null, 250),
  rocket('40mm-m576', '40mm', 'M576', 1.2, 30, 10, 200),
  { ...round('combustivel-lanca-chamas', 'chama', '', 0.1, 0, 0, 0.5), description: 'Uma carga para o lança-chamas.', stats: {} },
];

const ARMOR: Item[] = [
  armor('placa-ferro', 'Placa de ferro', 'tronco', 12, 18, 5, 15, 600, 'Chapa pesada de ferro para o peito e as costas.'),
  armor('armadura-militar', 'Armadura militar', 'tronco', 6, 20, 8, 12, 4000, 'Colete de tropa, a melhor proteção para o peso.'),
  armor('capacete-moto', 'Capacete de moto', 'cabeca', 1.2, 5, 2, 2, 150, 'Capacete de motociclista.'),
  armor('capacete-panela', 'Capacete de panela', 'cabeca', 4, 8, 5, 8, 120, 'Panela de ferro virada em capacete.'),
  armor('capacete-militar', 'Capacete militar', 'cabeca', 1.5, 7, 4, 7, 900, 'Capacete de aço com tiras.'),
  armor('capacete-elite', 'Capacete de elite', 'cabeca', 1.5, 10, 7, 12, 2500, 'O melhor capacete de tropa.'),
];

const sight = (id: string, name: string, fits: string, accuracy: number, batteries: number, weight: number, price: number): Item => ({
  id,
  name,
  kind: 'acessorio',
  weight,
  price,
  description: 'Acessório de mira.',
  stats: { 'Serve em': fits, 'Aumento da precisão': accuracy, Baterias: batteries },
});
const ATTACHMENTS: Item[] = [
  sight('mira-laser', 'Mira laser', 'pistolas e rifles', 1, 1, 0.25, 5000),
  sight('luneta-pistola', 'Luneta de pistola 20x20', 'pistolas', 1, 0, 0.5, 1200),
  sight('luneta-2x20', 'Luneta de rifle 2x20', 'rifles e bestas', 1, 0, 0.35, 2000),
  sight('luneta-8x32', 'Luneta de rifle 8x32', 'rifles e bestas', 2, 0, 0.45, 13000),
  sight('luneta-24x50', 'Luneta de rifle 24x50', 'rifles e bestas', 3, 0, 0.66, 32500),
  sight('mira-digital', 'Mira digital', 'rifles', 4, 4, 0.75, 75000),
];

const jug = (id: string, name: string, litres: number, weight: number, price: number, level: number): Item =>
  plain('recipiente', id, name, weight, price, level, 'Recipiente para líquidos.', { Volume: `${litres} L` });
const CONTAINERS: Item[] = [
  jug('garrafa-vidro', 'Garrafa de vidro', 1, 0.35, 1, 1),
  jug('galao-metal-pequeno', 'Galão de metal pequeno', 5, 1.5, 6, 1),
  jug('galao-metal-medio', 'Galão de metal médio', 10, 2.5, 10, 2),
  jug('galao-metal-grande', 'Galão de metal grande', 20, 4.5, 18, 2),
  jug('galao-plastico-medio', 'Galão de plástico médio', 10, 0.6, 25, 3),
  jug('galao-plastico-grande', 'Galão de plástico grande', 20, 1, 45, 3),
  jug('barril-metal', 'Barril de metal', 208, 21, 120, 3),
  jug('barril-plastico', 'Barril de plástico', 208, 8, 400, 4),
];

const device = (id: string, name: string, weight: number, price: number, level: number, stats: Stats): Item => plain('aparelho', id, name, weight, price, level, 'Aparelho elétrico.', stats);
const DEVICES: Item[] = [
  { ...device('gerador-1kw', 'Gerador de 1 kW', 95, 7000, 4, { 'Eletricidade gerada': '1000 W', 'Combustível gasto': 7.2 }), description: 'Gerador a combustível.' },
  { ...device('painel-solar', 'Painel solar de 120 W', 12, 13500, 4, { 'Eletricidade gerada': '120 W' }), description: 'Gera eletricidade sem combustível.' },
  device('carregador-baterias', 'Carregador de baterias', 0.2, 80, 3, { 'Eletricidade gasta': '150 W' }),
  device('maquina-solda', 'Máquina de solda', 12, 1500, 4, { 'Eletricidade gasta': '5500 W', Mecânica: 100 }),
  device('monitor-cardiaco', 'Monitor cardíaco', 8, 2500, 4, { 'Eletricidade gasta': '550 W', Medicina: 70 }),
  device('bomba-infusao', 'Bomba de infusão', 2.3, 1200, 4, { 'Eletricidade gasta': '350 W', Medicina: 50, Veterinária: 40 }),
  device('ventilador-medico', 'Ventilador médico', 7.5, 3000, 4, { 'Eletricidade gasta': '850 W', Medicina: 80 }),
  device('kit-intubacao', 'Kit de intubação', 0.8, 400, 4, { 'Eletricidade gasta': '150 W', Medicina: 40 }),
  device('sensor-ultrassonico', 'Sensor ultrassônico', 19.8, 8000, 4, { 'Eletricidade gasta': '950 W', Visão: '500%' }),
  { ...plain('aparelho', 'bateria-carregada', 'Bateria carregada', 0.05, 12, 3, 'Bateria pronta para uso.'), stats: {} },
  { ...plain('aparelho', 'bateria-descarregada', 'Bateria descarregada', 0.05, 8, 3, 'Bateria vazia: precisa do carregador.'), stats: {} },
];

const aid = (id: string, name: string, weight: number, potential: number, price: number, level: number): Item =>
  plain('primeiros-socorros', id, name, weight, price, level, 'Estanca sangramento durante o combate.', { 'Potencial de cura': potential });
const FIRST_AID: Item[] = [
  aid('bolsa-primeiros-socorros', 'Bolsa de primeiros socorros', 1.8, 5, 25, 1),
  aid('kit-basico', 'Kit básico de primeiros socorros', 0.75, 5, 40, 1),
  aid('kit-avancado', 'Kit avançado de primeiros socorros', 2, 15, 200, 3),
  aid('kit-superior', 'Kit superior de primeiros socorros', 5, 50, 900, 4),
];

const tool = (id: string, name: string, weight: number, price: number, level: number, stats: Stats): Item => plain('ferramenta', id, name, weight, price, level, 'Ferramenta: soma à perícia de quem a usa.', stats);
const TOOLS: Item[] = [
  tool('binoculo-basico', 'Binóculo básico', 0.2, 80, 2, { Visão: '120%', Caça: 10 }),
  tool('binoculo-avancado', 'Binóculo avançado', 0.8, 600, 4, { Visão: '180%', Caça: 20 }),
  tool('aplicador-bolus', 'Aplicador de remédio para animais', 0.1, 25, 2, { Veterinária: 20 }),
  tool('pinca-cirurgica', 'Pinça cirúrgica', 0.05, 20, 2, { Medicina: 15, Veterinária: 15, Mecânica: 5 }),
  tool('equipo-soro', 'Equipo de soro', 0.1, 15, 2, { Medicina: 15 }),
  tool('seringa-metal', 'Seringa de metal', 0.05, 18, 2, { Medicina: 3, Veterinária: 25 }),
  tool('alicate', 'Alicate', 0.25, 12, 1, { Veterinária: 5, Mecânica: 15 }),
  tool('bisturi', 'Bisturi', 0.02, 25, 2, { Medicina: 20, Veterinária: 20 }),
  tool('chave-fenda', 'Chave de fenda', 0.05, 10, 1, { Mecânica: 20 }),
  tool('estetoscopio', 'Estetoscópio', 0.1, 60, 3, { Medicina: 25, Veterinária: 15 }),
  tool('fio-sutura', 'Fio de sutura', 0.005, 6, 1, { Medicina: 15, Veterinária: 10 }),
  tool('seringa', 'Seringa', 0.03, 8, 1, { Medicina: 20, Veterinária: 10 }),
  tool('termometro', 'Termômetro', 0.05, 15, 2, { Medicina: 15, Veterinária: 10 }),
  tool('chave-inglesa', 'Chave inglesa', 0.15, 20, 2, { Mecânica: 25 }),
];

const MISC: Item[] = [
  plain('diverso', 'anel-ouro', 'Anel de ouro', 0.02, 100, 4, 'Joia.'),
  plain('diverso', 'discos-musica', 'Discos de música', 0.15, 10, 2, 'Discos antigos.'),
  plain('diverso', 'almanaque-nautico', 'Almanaque náutico', 0.2, 50, 3, 'Tabelas para se localizar pelos astros.'),
  plain('diverso', 'sextante', 'Sextante', 1.4, 5, 3, 'Instrumento de navegação.'),
];

export const CATALOG: readonly Item[] = [...MELEE, ...RANGED, ...AMMO, ...ARMOR, ...ATTACHMENTS, ...CONTAINERS, ...DEVICES, ...FIRST_AID, ...TOOLS, ...MISC];
