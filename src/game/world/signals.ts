/**
 * Sinais vistos de longe: coisas que chamam atenção além do raio de visão da caravana,
 * como as luzes de uma cidade à noite ou uma coluna de fumaça de dia.
 *
 * O alcance de um sinal é um bônus somado à visão atual da caravana: se ela enxerga
 * 25 km e a fumaça dá +35 km, a fumaça é vista a até 60 km. Assim, tudo que aumentar a
 * visão (uma luneta, por exemplo) aumenta junto a distância dos sinais. Avistar um sinal
 * mostra que há algo ali, mas não revela o terreno nem o que é.
 *
 * Para o futuro (caravanas com lanterna, fogueiras, incêndios...), basta registrar uma
 * nova fonte com registerSignalSource, devolvendo os sinais que ela emite agora.
 */
import type { Sky } from './sky';
import { TILE_KM } from './terrain';
import type { Settlement, SettlementType } from './worldMap';

/** Como o sinal aparece no mapa. */
export type SignalLook = 'luz' | 'fumaca';

export interface SignalKind {
  look: SignalLook;
  /** Nome mostrado ao passar o mouse, quando o lugar não é conhecido. */
  label: string;
  /** Bônus de alcance em km, somado à visão, com sol pleno e na noite fechada; entre os dois, segue a luz do sol. */
  dayKm: number;
  nightKm: number;
}

/** Tipos de sinal conhecidos. Novos tipos entram aqui. */
export const SIGNAL_KINDS = {
  // Sem itens, numa noite sem lua (4 km) e num dia claro (25 km), dá: cidade 44 e 75 km,
  // forte 34 e 65 km, vilarejo grande 24 e 55 km.
  'luzes-cidade': { look: 'luz', label: 'Luzes ao longe', dayKm: 0, nightKm: 40 },
  'luzes-forte': { look: 'luz', label: 'Luzes ao longe', dayKm: 0, nightKm: 30 },
  'luzes-vilarejo': { look: 'luz', label: 'Luzes ao longe', dayKm: 0, nightKm: 20 },
  'fumaca-cidade': { look: 'fumaca', label: 'Fumaça ao longe', dayKm: 50, nightKm: 0 },
  'fumaca-forte': { look: 'fumaca', label: 'Fumaça ao longe', dayKm: 40, nightKm: 0 },
  'fumaca-vilarejo': { look: 'fumaca', label: 'Fumaça ao longe', dayKm: 30, nightKm: 0 },
  // Ainda sem fonte no jogo; ficam prontos para caravanas e acampamentos (15 e 20 km sem lua).
  lanterna: { look: 'luz', label: 'Uma luz ao longe', dayKm: 0, nightKm: 11 },
  fogueira: { look: 'luz', label: 'Uma fogueira ao longe', dayKm: 0, nightKm: 16 },
} satisfies Record<string, SignalKind>;

export type SignalKindId = keyof typeof SIGNAL_KINDS;

/** Um sinal emitido agora por algo no mapa. */
export interface Signal {
  /** Único por emissor e tipo, para a cena reaproveitar o desenho. */
  id: string;
  kind: SignalKindId;
  /** Posição em casas. */
  x: number;
  y: number;
  /** Multiplica o bônus de alcance, de 0 a 1 (lugares menores são vistos de menos longe). */
  strength: number;
  /**
   * Quão forte o sinal aparece no mapa, de 0 a 1: tamanho e brilho da luz ou da fumaça.
   * Segue o tamanho do emissor (tier da localidade; no futuro, o tamanho da caravana,
   * quantos veículos ela tem...).
   */
  intensity: number;
  /**
   * Raio do emissor em casas (0 para um ponto). O alcance é medido até a borda dele, para que
   * um lugar grande desenhado perto da caravana mostre o sinal; o sinal só some quando o centro
   * entra na visão.
   */
  radius?: number;
}

/** O que uma fonte de sinais precisa saber do jogo. */
export interface SignalContext {
  sky: Sky;
  /** Visão atual da caravana em km, já com modificadores (itens, terreno...). */
  visionKm: number;
  settlements: readonly Settlement[];
  settlementType(s: Settlement): SettlementType;
}

export type SignalSource = (ctx: SignalContext) => Signal[];

/** Bônus de alcance atual de um tipo de sinal, em km (somado à visão da caravana). */
export function signalBonusKm(kind: SignalKindId, sky: Sky): number {
  const k: SignalKind = SIGNAL_KINDS[kind];
  return k.nightKm + (k.dayKm - k.nightKm) * sky.sun;
}

/** Peso de cada tipo de localidade no alcance dos sinais dela. */
const SETTLEMENT_SIGNALS: Record<
  SettlementType,
  { luz: SignalKindId; fumaca: SignalKindId; strength: number; intensity: number; radius: number }
> = {
  // radius: meia largura das construções no zoom mais próximo, em casas (5 km cada).
  cidade: { luz: 'luzes-cidade', fumaca: 'fumaca-cidade', strength: 1, intensity: 1, radius: 3.2 },
  'forte-medio': { luz: 'luzes-forte', fumaca: 'fumaca-forte', strength: 1, intensity: 0.85, radius: 3 },
  'forte-pequeno': { luz: 'luzes-forte', fumaca: 'fumaca-forte', strength: 0.8, intensity: 0.7, radius: 2.3 },
  'vilarejo-grande': { luz: 'luzes-vilarejo', fumaca: 'fumaca-vilarejo', strength: 1, intensity: 0.7, radius: 2.8 },
  'vilarejo-medio': { luz: 'luzes-vilarejo', fumaca: 'fumaca-vilarejo', strength: 0.8, intensity: 0.55, radius: 2.4 },
  'vilarejo-pequeno': { luz: 'luzes-vilarejo', fumaca: 'fumaca-vilarejo', strength: 0.6, intensity: 0.4, radius: 2.2 },
};

/** Localidades: luzes à noite e fumaça de dia, mais fortes quanto maior o lugar. */
export const settlementSignals: SignalSource = (ctx) => {
  const out: Signal[] = [];
  for (const s of ctx.settlements) {
    const sig = SETTLEMENT_SIGNALS[ctx.settlementType(s)];
    const base = { x: s.x, y: s.y, strength: sig.strength, intensity: sig.intensity, radius: sig.radius };
    if (ctx.sky.sun < 1) out.push({ ...base, id: `${s.id}:luz`, kind: sig.luz });
    if (ctx.sky.sun > 0) out.push({ ...base, id: `${s.id}:fumaca`, kind: sig.fumaca });
  }
  return out;
};

const sources: SignalSource[] = [settlementSignals];

/** Acrescenta uma fonte de sinais (caravanas, fogueiras...). Devolve uma função que a remove. */
export function registerSignalSource(source: SignalSource): () => void {
  sources.push(source);
  return () => {
    const i = sources.indexOf(source);
    if (i >= 0) sources.splice(i, 1);
  };
}

/** Um sinal que a caravana avista além do raio de visão. */
export interface SeenSignal extends Signal {
  /** Quão nítido, de 0 (no limite do alcance) a 1 (perto). */
  clarity: number;
}

/**
 * Sinais que a caravana em (x, y) avista agora, além do próprio raio de visão (até a visão
 * somada ao bônus do sinal). Dentro do raio o lugar já é visto e o sinal não aparece.
 */
export function seenSignals(ctx: SignalContext, x: number, y: number): SeenSignal[] {
  const seen: SeenSignal[] = [];
  const vision = ctx.visionKm;
  for (const source of sources) {
    for (const s of source(ctx)) {
      const bonus = signalBonusKm(s.kind, ctx.sky) * s.strength;
      if (bonus <= 0) continue;
      const range = vision + bonus;
      // O sinal some quando o centro do emissor entra na visão, e alcança até a borda dele.
      const center = Math.hypot(s.x - x, s.y - y) * TILE_KM;
      const d = Math.max(0, center - (s.radius ?? 0) * TILE_KM);
      if (center <= vision || d > range) continue;
      seen.push({ ...s, clarity: Math.min(1, (range - d) / Math.max(1, bonus * 0.3)) });
    }
  }
  return seen;
}
