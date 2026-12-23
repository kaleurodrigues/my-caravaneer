import { PRODUCTS, type Product } from '../items/products';
import { TIER_LEVEL, shopFor, soldInShop, townPlaces, type ShopId, type TownPlaceId } from './shops';
import type { Faction, Settlement, SettlementType } from './worldMap';

/**
 * Preços dos mercados. Cada localidade tem um estoque normal de cada produto: grande do que a facção
 * produz, pequeno do que ela precisa. O preço sai do estoque, então comprar encarece e vender barateia,
 * e com os dias tudo volta ao normal. As lojas da localidade dividem os produtos (shops.ts).
 */

const MILK = ['leite-vaca', 'leite-cabra', 'leite-ovelha'];
const CHEESE = ['queijo-vaca', 'queijo-cabra', 'queijo-ovelha'];
const MEAT = ['carne-bovina', 'carne-cabra', 'carne-cordeiro'];
const VEGETABLES = ['feijao', 'ervilha', 'batata', 'cenoura', 'cogumelo'];
const CLOTHES = ['camisa', 'calca', 'sapatos', 'chapeu', 'jaqueta', 'colete', 'turbante', 'jaqueta-couro', 'colete-couro', 'camisa-lona', 'calca-lona'];
const ANIMALS = ['burro', 'boi', 'cavalo', 'camelo', 'ovelha', 'cabra'];
const WHEELS = ['carroca-pequena', 'carroca-media', 'carroca-grande', 'carroca-fibra', 'vagao-metal', 'carro-leve', 'carro-grande', 'caminhao'];
const FOOD = [...MILK, ...CHEESE, ...MEAT, ...VEGETABLES, 'insetos', 'carne-jerboa', 'carne-lagarto', 'carne-cobra'];

/** O que cada facção vende barato e o que ela paga bem para ter. */
export const FACTION_TRADE: Record<Faction, { makes: string[]; needs: string[] }> = {
  nomades: { makes: [...MEAT, ...MILK, ...CHEESE, 'la', 'pele', 'sebo', ...ANIMALS], needs: ['hay', 'water', 'medicine', ...CLOTHES] },
  aguadeiros: { makes: ['water', 'hay', ...VEGETABLES, 'algodao', 'cannabis'], needs: [...MEAT, ...CHEESE, 'fuel', ...CLOTHES] },
  xerifes: { makes: ['tecido', 'fio', 'couro', 'vela', 'sabao', 'papel', 'medicine', ...CLOTHES], needs: ['algodao', 'la', 'pele', 'sebo', 'soda'] },
  legiao: { makes: ['sal', 'soda', 'calcario', 'cal', 'cimento', 'rifle-sucata', 'armadura-sucata'], needs: [...FOOD, 'water', 'alcool', ...CLOTHES] },
  sucateiros: { makes: ['petroleo', 'fuel', 'lubrificante', 'alcool', ...WHEELS], needs: [...FOOD, 'water', 'hay'] },
};
/** Nível dos produtos que não saem em qualquer vilarejo: roupas simples a partir do médio e fabricados a partir do grande. */
const GOODS_LEVEL: Record<string, number> = {
  ...Object.fromEntries(['camisa', 'calca', 'chapeu'].map((id) => [id, 2])),
  ...Object.fromEntries(
    [...CHEESE, 'fio', 'tecido', 'couro', 'papel', 'soda', 'cal', 'cimento', 'fuel', 'lubrificante', 'alcool', 'cannabis', 'sapatos', 'jaqueta', 'colete', 'turbante', 'jaqueta-couro', 'colete-couro'].map((id) => [id, 3]),
  ),
};
/** Matéria-prima: os vilarejos de quem a produz vendem barato, e a cidade, que fabrica, paga bem por ela. */
const RAW = ['la', 'pele', 'sebo', 'algodao', 'sal', 'calcario', 'petroleo'];

/** O que uma localidade vende barato e o que ela paga bem para ter, pela facção e pelo tier. */
export function tradeOf(faction: Faction, type: SettlementType): { makes: string[]; needs: string[] } {
  const { makes, needs } = FACTION_TRADE[faction];
  if (type === 'cidade') return { makes: makes.filter((id) => !RAW.includes(id)), needs: [...needs, ...makes.filter((id) => RAW.includes(id))] };
  return {
    makes: makes.filter((id) => {
      const p = PRODUCTS.find((x) => x.id === id)!;
      return soldInShop(p, faction, type) ?? (GOODS_LEVEL[id] ?? 1) <= TIER_LEVEL[type];
    }),
    needs,
  };
}

/** O que cada facção proíbe de comprar e vender. */
export const FORBIDDEN: Partial<Record<Faction, string[]>> = { xerifes: ['alcool', 'cannabis'] };
/** À venda em qualquer lugar, para ninguém ficar preso sem mantimentos. */
const ESSENTIAL = ['water', 'hay', 'medicine', 'feijao', 'ervilha', 'insetos', 'carne-lagarto'];
/** Só aparece à venda se alguém tiver vendido ali. */
const NEVER_SOLD = ['ouro', 'carne-camelo', 'leite-camela', 'carne-burro', 'leite-burra', 'carne-cavalo', 'leite-egua'];

/** Valor, em dinheiro, do estoque de referência de cada produto. */
const SIZE: Record<SettlementType, number> = {
  'vilarejo-pequeno': 200,
  'vilarejo-medio': 350,
  'vilarejo-grande': 600,
  cidade: 1500,
  'forte-pequeno': 250,
  'forte-medio': 500,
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
const LEVEL = { makes: 1.4, normal: 1, needs: 0.4 };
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
  role: 'makes' | 'normal' | 'needs';
  /** A loja não trabalha com o produto: não vende, e compra pagando menos. */
  wrong?: boolean;
}

export class Market {
  /** Lojas e serviços da localidade. */
  readonly places: TownPlaceId[];
  /** O que sai barato e o que vale mais aqui. */
  readonly trade: { makes: string[]; needs: string[] };

  constructor(
    readonly place: Pick<Settlement, 'id' | 'faction'>,
    private readonly type: SettlementType,
    readonly state: MarketState,
    /** Astúcia de quem negocia. */
    private readonly cunning: number,
  ) {
    this.places = townPlaces(type);
    this.trade = tradeOf(place.faction, type);
  }

  /** Ganho do mercador em cada compra ou venda: 20%, menos 1% por ponto de Astúcia. */
  get margin(): number {
    return Math.max(0.05, 0.2 - 0.01 * this.cunning);
  }

  /** Oferta de um produto, ou null se ele é proibido aqui. Com a loja, é a oferta dela. */
  offer(product: Product, shop?: ShopId): Offer | null {
    const { faction } = this.place;
    if (FORBIDDEN[faction]?.includes(product.id)) return null;
    const { makes, needs } = this.trade;
    const role = makes.includes(product.id) ? 'makes' : needs.includes(product.id) ? 'needs' : 'normal';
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
    return Math.max(4, Math.round(SIZE[this.type] / p.price));
  }

  /** Preço de uma unidade com `extra` unidades a mais (ou a menos) no estoque. */
  private unitPrice({ product: p, role }: Offer, extra: number): number {
    const stock = this.reference(p) * LEVEL[role] + this.delta(p) + extra;
    const scarcity = Math.min(2, Math.max(0.3, 2 - stock / this.reference(p)));
    return p.price * scarcity * (0.9 + 0.2 * noise(`${this.place.id}/${p.id}`));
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
