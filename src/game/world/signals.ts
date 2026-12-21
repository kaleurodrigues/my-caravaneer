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
  // Sem itens, numa noite sem lua (4 km) e num dia claro (25 km), dá: cidade 40 e 60 km,
  // forte 30 e 45 km, vilarejo 18 e 35 km.
  'luzes-cidade': { look: 'luz', label: 'Luzes ao longe', dayKm: 0, nightKm: 36 },
  'luzes-forte': { look: 'luz', label: 'Luzes ao longe', dayKm: 0, nightKm: 26 },
  'luzes-vilarejo': { look: 'luz', label: 'Luzes ao longe', dayKm: 0, nightKm: 14 },
  'fumaca-cidade': { look: 'fumaca', label: 'Fumaça ao longe', dayKm: 35, nightKm: 0 },
  'fumaca-forte': { look: 'fumaca', label: 'Fumaça ao longe', dayKm: 20, nightKm: 0 },
  'fumaca-vilarejo': { look: 'fumaca', label: 'Fumaça ao longe', dayKm: 10, nightKm: 0 },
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
  /** Intensidade de 0 a 1 (vilarejos pequenos brilham menos). */
  strength: number;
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
const SETTLEMENT_SIGNALS: Record<SettlementType, { luz: SignalKindId; fumaca: SignalKindId; strength: number }> = {
  cidade: { luz: 'luzes-cidade', fumaca: 'fumaca-cidade', strength: 1 },
  'forte-medio': { luz: 'luzes-forte', fumaca: 'fumaca-forte', strength: 1 },
  'forte-pequeno': { luz: 'luzes-forte', fumaca: 'fumaca-forte', strength: 0.8 },
  'vilarejo-grande': { luz: 'luzes-vilarejo', fumaca: 'fumaca-vilarejo', strength: 1 },
  'vilarejo-medio': { luz: 'luzes-vilarejo', fumaca: 'fumaca-vilarejo', strength: 0.8 },
  'vilarejo-pequeno': { luz: 'luzes-vilarejo', fumaca: 'fumaca-vilarejo', strength: 0.6 },
};

/** Localidades: luzes à noite e fumaça de dia, mais fortes quanto maior o lugar. */
export const settlementSignals: SignalSource = (ctx) => {
  const out: Signal[] = [];
  for (const s of ctx.settlements) {
    const sig = SETTLEMENT_SIGNALS[ctx.settlementType(s)];
    if (ctx.sky.sun < 1) out.push({ id: `${s.id}:luz`, kind: sig.luz, x: s.x, y: s.y, strength: sig.strength });
    if (ctx.sky.sun > 0) out.push({ id: `${s.id}:fumaca`, kind: sig.fumaca, x: s.x, y: s.y, strength: sig.strength });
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
 * Sinais que a caravana em (x, y) avista agora, além do próprio raio de visão.
 * O que já está dentro do raio é visto normalmente e não aparece aqui.
 */
export function seenSignals(ctx: SignalContext, x: number, y: number): SeenSignal[] {
  const seen: SeenSignal[] = [];
  const vision = ctx.visionKm;
  for (const source of sources) {
    for (const s of source(ctx)) {
      const bonus = signalBonusKm(s.kind, ctx.sky) * s.strength;
      if (bonus <= 0) continue;
      const range = vision + bonus;
      const d = Math.hypot(s.x - x, s.y - y) * TILE_KM;
      if (d <= vision || d > range) continue;
      seen.push({ ...s, clarity: Math.min(1, (range - d) / Math.max(1, bonus * 0.3)) });
    }
  }
  return seen;
}
