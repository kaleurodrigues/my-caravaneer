import type { CampStationId } from './camp/layout';
import type { TownPlaceId } from './world/shops';

/**
 * Ponte de eventos entre o Phaser (canvas) e o React (menus).
 * Mantida sem dependências para ser fácil de testar.
 */
export interface GameEvents {
  /** O Phaser terminou de carregar e o menu pode aparecer. */
  ready: void;
  /** Pede ao Phaser para trocar de cena. */
  'change-scene': SceneKey;
  /** Casa sob o cursor no mapa-múndi (null quando o cursor sai do mapa). */
  'world-hover': WorldHover | null;
  /** Pede à câmera do mapa para voltar a seguir a caravana. */
  'world-center': void;
  /** Zoom atual da cena aberta (mapa-múndi, acampamento ou localidade), para a barra de zoom do HUD. */
  'world-zoom': WorldZoom;
  /** Pede um nível de zoom: um passo (+1 aproxima, -1 afasta) ou um nível exato. */
  'world-zoom-to': { step: number } | { level: number };
  /** O HUD acabou de abrir e pede o zoom atual. */
  'world-zoom-ask': void;
  /** Liga ou desliga a visão política (territórios das facções em cores). */
  'world-political': boolean;
  /** Objeto do acampamento clicado: abre a parte da gestão que ele representa. */
  'camp-open': CampStationId;
  /** A caravana entra na localidade em que está. */
  'town-enter': void;
  /** Lugar da localidade clicado. */
  'town-open': TownPlaceId;
}

/**
 * Posições na barra de zoom, de 0 (mais afastado) a 1 (mais perto), em escala logarítmica.
 */
export interface WorldZoom {
  /** Onde o zoom está agora (anda junto com a animação). */
  t: number;
  /** Abaixo disto o zoom não chega (o mapa já enche a tela). */
  minT: number;
  /** Posição de cada nível de zoom. */
  levels: number[];
  /** Nível escolhido. */
  level: number;
}

export interface WorldHover {
  region: string;
  explored: boolean;
  city: string | null;
  /** Tipo da localidade sob o cursor (Cidade, Forte pequeno...), ou null. */
  kind: string | null;
}

export type SceneKey = 'MainMenu' | 'World' | 'Camp' | 'Town' | 'Battle';

type Handler<T> = (payload: T) => void;

export class EventBus<E extends object> {
  private handlers = new Map<keyof E, Set<Handler<never>>>();

  on<K extends keyof E>(event: K, handler: Handler<E[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as Handler<never>);
    return () => set.delete(handler as Handler<never>);
  }

  emit<K extends keyof E>(event: K, ...payload: E[K] extends void ? [] : [E[K]]): void {
    this.handlers.get(event)?.forEach((h) => (h as Handler<E[K]>)(payload[0] as E[K]));
  }
}

export const gameEvents = new EventBus<GameEvents>();
