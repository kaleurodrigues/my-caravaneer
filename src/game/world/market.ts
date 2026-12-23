import { PRODUCTS, type Product } from '../items/products';
import { shopFor, soldInShop, townPlaces, type ShopId, type TownPlaceId } from './shops';
import { getWorldMap, type Faction, type Settlement, type SettlementType } from './worldMap';

/**
 * Preços dos mercados. Cada localidade tem um estoque normal de cada produto: grande do que a facção
 * produz, pequeno do que ela precisa. O preço sai do estoque, então comprar encarece e vender barateia,
 * e com os dias tudo volta ao normal. As lojas da localidade dividem os produtos (shops.ts).
 */

const MILK = ['leite-vaca', 'leite-cabra', 'leite-ovelha'];
const CHEESE = ['queijo-vaca', 'queijo-cabra', 'queijo-ovelha'];
const MEAT = ['carne-bovina', 'carne-cabra', 'carne-cordeiro'];
const VEGETABLES = ['feijao', 'ervilha', 'batata', 'cenoura', 'cogumelo'];
const CLOTHES = ['camisa', 'calca', 'sapatos', 'chapeu', 'jaqueta', 'colete', 'turbante', 'jaqueta-couro', 'colete-couro'];
const ANIMALS = ['burro', 'boi', 'cavalo', 'camelo', 'ovelha', 'cabra'];
const WHEELS = ['carroca-pequena', 'carroca-media', 'carroca-grande', 'carroca-fibra', 'vagao-metal', 'carro-leve', 'carro-grande', 'caminhao'];
const FOOD = [...MILK, ...CHEESE, ...MEAT, ...VEGETABLES, 'insetos', 'carne-jerboa', 'carne-lagarto', 'carne-cobra', 'conserva'];

/** O que cada facção vende barato e o que ela paga bem para ter. */
export const FACTION_TRADE: Record<Faction, { makes: string[]; needs: string[] }> = {
  nomades: { makes: [...MEAT, ...MILK, ...CHEESE, 'la', 'pele', 'sebo', ...ANIMALS], needs: ['hay', 'water', 'medicine', ...CLOTHES] },
  aguadeiros: { makes: ['water', 'hay', ...VEGETABLES, 'algodao', 'cannabis', 'conserva'], needs: [...MEAT, ...CHEESE, 'fuel', ...CLOTHES] },
  xerifes: { makes: ['tecido', 'fio', 'couro', 'vela', 'sabao', 'papel', 'medicine', ...CLOTHES], needs: ['algodao', 'la', 'pele', 'sebo', 'soda'] },
  legiao: { makes: ['sal', 'soda', 'calcario', 'cal', 'cimento'], needs: [...FOOD, 'water', 'alcool', ...CLOTHES] },
  sucateiros: { makes: ['petroleo', 'fuel', 'lubrificante', 'alcool', ...WHEELS], needs: [...FOOD, 'water', 'hay'] },
};
/**
 * Cadeia de produção de cada facção. Cada vilarejo ou forte trabalha em um ou dois ramos (`branches`) e
 * paga bem pelo que sai dos outros. A cidade fabrica os produtos finais (`city`) com o que os vilarejos
 * vendem (`inputs`), e os vilarejos pagam bem pelos produtos finais. Animais, veículos e armas não entram
 * aqui: saem em toda localidade da facção que tenha a loja certa.
 */
export const CHAIN: Record<Faction, { branches: string[][]; city: string[]; inputs: string[] }> = {
  nomades: { branches: [MEAT, MILK, ['la', 'pele', 'sebo']], city: CHEESE, inputs: [...MILK, 'la', 'pele', 'sebo'] },
  // A conserva é nossa: os legumes dos vilarejos com o sal da Legião.
  aguadeiros: { branches: [['water', 'hay'], VEGETABLES, ['algodao', 'cannabis']], city: ['conserva'], inputs: [...VEGETABLES, 'sal'] },
  xerifes: { branches: [['tecido', 'fio', 'couro'], ['vela', 'sabao', 'papel'], ['medicine']], city: CLOTHES, inputs: ['tecido', 'fio', 'couro'] },
  legiao: { branches: [['sal'], ['soda'], ['calcario', 'cal']], city: ['cimento'], inputs: ['sal', 'calcario', 'cal'] },
  sucateiros: { branches: [['petroleo'], ['alcool'], ['lubrificante']], city: ['fuel'], inputs: ['petroleo', 'lubrificante'] },
};
/** Em quantos ramos a localidade trabalha, pelo tamanho. */
const BRANCH_COUNT: Record<SettlementType, number> = {
  'vilarejo-pequeno': 1,
  'vilarejo-medio': 1,
  'vilarejo-grande': 2,
  'forte-pequeno': 1,
  'forte-medio': 2,
  cidade: 0,
};

/**
 * Primeiro ramo de cada localidade do mapa. Cada uma fica com o ramo menos comum entre as três mais
 * próximas da mesma facção, para que vizinhas tenham o que trocar.
 */
let plan: Map<string, number> | null = null;
function firstBranch(faction: Faction, id: string): number {
  if (!plan) {
    plan = new Map();
    const places = getWorldMap().settlements.filter((x) => x.type !== 'cidade');
    for (const place of places) {
      const total = CHAIN[place.faction].branches.length;
      const near = places
        .filter((x) => x.faction === place.faction && plan!.has(x.id))
        .sort((x, y) => Math.hypot(x.x - place.x, x.y - place.y) - Math.hypot(y.x - place.x, y.y - place.y))
        .slice(0, 3);
      // Conta os ramos das vizinhas; as grandes ocupam dois.
      const used = Array<number>(total).fill(0);
      for (const x of near) for (let i = 0; i < BRANCH_COUNT[x.type]; i++) used[(plan.get(x.id)! + i) % total]++;
      const start = Math.floor(noise('ramo/' + place.id) * total);
      const order = Array.from({ length: total }, (_, i) => (start + i) % total);
      plan.set(place.id, order.reduce((best, i) => (used[i] < used[best] ? i : best)));
    }
  }
  return plan.get(id) ?? Math.floor(noise('ramo/' + id) * CHAIN[faction].branches.length);
}

/** O que sai dos ramos em que a localidade trabalha. */
function branchGoods(faction: Faction, type: SettlementType, id: string): string[] {
  const all = CHAIN[faction].branches;
  const first = firstBranch(faction, id);
  return Array.from({ length: BRANCH_COUNT[type] }, (_, i) => all[(first + i) % all.length]).flat();
}

/**
 * O que uma localidade vende barato e o que ela paga bem para ter. Sem o id, vale a lista da facção
 * inteira para aquele tier, sem dividir por ramo.
 */
export interface Trade {
  /** Produzido aqui: sai barato. */
  makes: string[];
  /** A facção inteira não produz: falta cheia, paga o preço mais alto. */
  needs: string[];
  /** A cidade usa para fabricar: paga bem. */
  uses: string[];
  /** Um vizinho da mesma facção produz: falta leve, paga um pouco acima do normal. */
  wants: string[];
}
export function tradeOf(faction: Faction, type: SettlementType, id?: string): Trade {
  const { makes, needs } = FACTION_TRADE[faction];
  const { branches, city, inputs } = CHAIN[faction];
  const product = (x: string) => PRODUCTS.find((y) => y.id === x)!;
  // Animais, veículos e armas: quem decide é a loja, pelo tier.
  const shops = makes.filter((x) => soldInShop(product(x), faction, type));
  if (type === 'cidade') return { makes: [...city, ...shops], needs, uses: inputs.filter((x) => !city.includes(x) && !needs.includes(x)), wants: [] };
  const all = branches.flat();
  if (id === undefined) return { makes: [...all, ...shops], needs, uses: [], wants: [] };
  const mine = branchGoods(faction, type, id);
  const wanted = [...all, ...city].filter((x) => !mine.includes(x) && !needs.includes(x));
  return { makes: [...mine, ...shops], needs, uses: [], wants: [...new Set(wanted)] };
}

/** O que cada facção proíbe de comprar e vender. */
export const FORBIDDEN: Partial<Record<Faction, string[]>> = { xerifes: ['alcool', 'cannabis'] };
/** À venda em qualquer lugar, para ninguém ficar preso sem mantimentos. */
const ESSENTIAL = ['water', 'hay', 'medicine', 'feijao', 'ervilha', 'insetos', 'carne-lagarto'];
/** Só aparece à venda se alguém tiver vendido ali. */
const NEVER_SOLD = ['ouro', 'carne-camelo', 'leite-camela', 'carne-burro', 'leite-burra', 'carne-cavalo', 'leite-egua'];

/** Estoque de referência de cada produto, em unidades. */
const SIZE: Record<SettlementType, number> = {
  'vilarejo-pequeno': 150,
  'vilarejo-medio': 300,
  'vilarejo-grande': 600,
  cidade: 2000,
  'forte-pequeno': 200,
  'forte-medio': 500,
};
/** Produtos miúdos, negociados em quantidade maior. */
const LOT: Record<string, number> = { water: 10, medicine: 5, vela: 10, papel: 5, tecido: 5, 'ovo-lagarto': 5, 'ovo-cobra': 5 };
/** Valor, em dinheiro, do estoque de referência de cada equipamento. */
const GEAR_SIZE: Record<SettlementType, number> = {
  'vilarejo-pequeno': 600,
  'vilarejo-medio': 1200,
  'vilarejo-grande': 2400,
  cidade: 8000,
  'forte-pequeno': 800,
  'forte-medio': 2000,
};
/** Estoque de referência de cada transporte: são caros demais para sair do valor. */
const TRANSPORT_SIZE: Record<SettlementType, number> = {
  'vilarejo-pequeno': 4,
  'vilarejo-medio': 5,
  'vilarejo-grande': 7,
  cidade: 8,
  'forte-pequeno': 4,
  'forte-medio': 6,
};
/** Estoque normal, em relação ao de referência. */
const LEVEL = { makes: 1.4, normal: 1, wants: 0.7, uses: 0.55, needs: 0.4 };
/** Loja que não trabalha com o produto compra assim mesmo, mas paga só esta parte do valor. */
export const WRONG_SHOP = 0.5;
/** Parte da diferença para o normal que some a cada dia. */
export const RECOVERY = 0.15;

/** O que o jogador mudou no estoque de uma localidade; `at` é quando, em dias. */
export interface MarketState {
  at: number;
  delta: Record<string, number>;
}

/** Sorteio fixo de 0 a 1 para cada lugar e produto. */
function noise(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

export interface Offer {
  product: Product;
  /** Unidades à venda. */
  stock: number;
  role: keyof typeof LEVEL;
  /** A loja não trabalha com o produto: não vende, e compra pagando menos. */
  wrong?: boolean;
}

export class Market {
  /** Lojas e serviços da localidade. */
  readonly places: TownPlaceId[];
  /** O que sai barato e o que vale mais aqui. */
  readonly trade: Trade;

  constructor(
    readonly place: Pick<Settlement, 'id' | 'faction'>,
    private readonly type: SettlementType,
    readonly state: MarketState,
    /** Astúcia de quem negocia. */
    private readonly cunning: number,
  ) {
    this.places = townPlaces(type);
    this.trade = tradeOf(place.faction, type, place.id);
  }

  /** Ganho do mercador em cada compra ou venda: 20%, menos 1% por ponto de Astúcia. */
  get margin(): number {
    return Math.max(0.05, 0.2 - 0.01 * this.cunning);
  }

  /** Oferta de um produto, ou null se ele é proibido aqui. Com a loja, é a oferta dela. */
  offer(product: Product, shop?: ShopId): Offer | null {
    const { faction } = this.place;
    if (FORBIDDEN[faction]?.includes(product.id)) return null;
    const { makes, needs, uses, wants } = this.trade;
    const has = (list: string[]) => list.includes(product.id);
    const role = has(makes) ? 'makes' : has(needs) ? 'needs' : has(uses) ? 'uses' : has(wants) ? 'wants' : 'normal';
    const sold =
      soldInShop(product, faction, this.type) ??
      (role === 'makes' || ESSENTIAL.includes(product.id) || (this.type === 'cidade' && !NEVER_SOLD.includes(product.id)));
    const usual = sold ? this.reference(product) * LEVEL[role] : 0;
    const stock = Math.max(0, Math.floor(usual + this.delta(product) + 1e-9));
    // O que se vende à loja errada vai para o estoque da localidade e aparece na loja certa.
    if (shop && shopFor(product, this.places) !== shop) return { product, stock: 0, role, wrong: true };
    return { product, stock, role };
  }

  private delta(p: Product): number {
    return this.state.delta[p.id] ?? 0;
  }

  /** Estoque de referência: com ele, o preço é o médio. */
  private reference(p: Product): number {
    if (p.category === 'transportes') return TRANSPORT_SIZE[this.type];
    if (p.category === 'equipamentos') return Math.max(4, Math.round(GEAR_SIZE[this.type] / p.price));
    return SIZE[this.type] * (LOT[p.id] ?? 1);
  }

  /** Preço de uma unidade com `extra` unidades a mais (ou a menos) no estoque. */
  private unitPrice({ product: p, role }: Offer, extra: number): number {
    const stock = this.reference(p) * LEVEL[role] + this.delta(p) + extra;
    const scarcity = Math.min(2, Math.max(0.3, 2 - stock / this.reference(p)));
    return p.price * scarcity ** (p.swing ?? 1) * (0.9 + 0.2 * noise(`${this.place.id}/${p.id}`));
  }

  /** Quanto custa comprar `n` unidades; cada uma sai mais cara que a anterior. */
  buyTotal(offer: Offer, n: number): number {
    let sum = 0;
    for (let i = 1; i <= n; i++) sum += this.unitPrice(offer, -i);
    return this.charge(sum);
  }

  private charge(sum: number): number {
    return Math.ceil(sum * (1 + this.margin) * 100 - 1e-6) / 100;
  }

  /** Quanto o mercado paga por `n` unidades; cada uma vale menos que a anterior. */
  sellTotal(offer: Offer, n: number): number {
    let sum = 0;
    for (let i = 1; i <= n; i++) sum += this.unitPrice(offer, i);
    return Math.floor(sum * (1 - this.margin) * (offer.wrong ? WRONG_SHOP : 1) * 100 + 1e-6) / 100;
  }

  /** Quantas unidades dá para comprar com esse dinheiro. */
  affordable(offer: Offer, money: number): number {
    let sum = 0;
    for (let n = 1; n <= offer.stock; n++) {
      sum += this.unitPrice(offer, -n);
      if (this.charge(sum) > money + 1e-9) return n - 1;
    }
    return offer.stock;
  }

  /** Muda o estoque depois de uma venda (+) ou compra (-) do jogador. */
  move(id: string, n: number): void {
    this.state.delta[id] = (this.state.delta[id] ?? 0) + n;
  }

  /** Tudo que está à venda numa loja, mais tudo que o jogador tem: toda loja compra de tudo. */
  offers(shop: ShopId, holding: (p: Product) => number): Offer[] {
    return PRODUCTS.flatMap((p) => {
      const offer = this.offer(p, shop);
      return offer && (offer.stock > 0 || holding(p) > 0) ? [offer] : [];
    });
  }
}

/** Traz o estoque de volta para o normal pelo tempo que passou. */
export function recover(state: MarketState, now: number): void {
  const left = (1 - RECOVERY) ** Math.max(0, now - state.at);
  for (const id of Object.keys(state.delta)) {
    state.delta[id] *= left;
    if (Math.abs(state.delta[id]) < 0.5) delete state.delta[id];
  }
  state.at = now;
}
