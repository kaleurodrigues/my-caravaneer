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
}

export interface WorldHover {
  terrain: string;
  speed: number;
  region: string;
  locked: boolean;
  explored: boolean;
  city: string | null;
}

export type SceneKey = 'MainMenu' | 'World';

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
