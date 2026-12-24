/** Versões da chapa dos botões (tools/23_chapa_botoes.py). */
export const PLATE_VERSIONS = 8;

/** Tudo que é desenhado sobre a chapa: botões e placas de título. */
const PLATES = '.menu-button, .hud-button, .town-item, .cargo-categories .equip-item, .market-filter .equip-item, .equip-panel > h3';

/** Número sorteado a partir do texto: o mesmo botão tem sempre as mesmas marcas. */
function hash(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return (h ^ (h >>> 15)) >>> 0;
}

/** Versão da chapa (1 a PLATE_VERSIONS) para um texto, pulando as que os vizinhos já usam enquanto sobrar alguma. */
export function pickPlate(text: string, used: ReadonlySet<number>): number {
  const first = hash(text) % PLATE_VERSIONS;
  for (let i = 0; i < PLATE_VERSIONS; i++) {
    const n = ((first + i) % PLATE_VERSIONS) + 1;
    if (!used.has(n)) return n;
  }
  return first + 1;
}

/**
 * Dá uma versão da chapa a cada botão que aparece dentro de `root`, em `data-chapa`; o CSS troca a moldura
 * e o pedaço do miolo. Quem já tem versão fica com ela, mesmo que o texto mude.
 */
export function varyPlates(root: HTMLElement): () => void {
  const assign = () => {
    for (const el of root.querySelectorAll<HTMLElement>(PLATES)) {
      if (el.dataset.chapa) continue;
      const used = new Set([...(el.parentElement?.children ?? [])].map((s) => Number((s as HTMLElement).dataset.chapa)));
      el.dataset.chapa = String(pickPlate(el.title + el.textContent, used));
    }
  };
  assign();
  const observer = new MutationObserver(assign);
  observer.observe(root, { childList: true, subtree: true });
  return () => observer.disconnect();
}
