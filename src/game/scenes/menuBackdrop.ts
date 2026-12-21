/**
 * Fundo do menu em pixel art, pintado pixel a pixel numa resolução baixa e depois ampliado.
 * Sem Phaser aqui: só calcula os pixels (RGBA), para poder testar e redesenhar ao mudar a tela.
 *
 * Camadas: céu em faixas pontilhadas, sol com brilho e faixas, nuvens, ruínas no horizonte,
 * dunas distantes e do meio (fundo) e dunas da frente (por cima da caravana).
 */

type RGB = [number, number, number];
const hex = (n: number): RGB => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const mix = (a: RGB, b: RGB, t: number): RGB => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

/** Matriz de Bayer 4x4: decide, pixel a pixel, para que lado vai o pontilhado. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const bayer = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];

/** Céu do topo (noite chegando) até o horizonte (pôr do sol). */
const SKY = [0x2b1540, 0x3f1d4f, 0x5a2659, 0x7d305f, 0xa1405d, 0xc45751, 0xe0744a, 0xf09a52].map(hex);
const SUN_TOP = hex(0xfff2b8);
const SUN_MID = hex(0xffd27a);
const SUN_LOW = hex(0xffa95a);
const GLOW = hex(0xffc27a);
const CLOUD_TOP = hex(0x8e4a6c);
const CLOUD_MID = hex(0xc96a68);
const CLOUD_LIT = hex(0xffb27a);
const RUIN = hex(0x7b3b45);
const RUIN_LIT = hex(0xd8774f);

interface DuneStyle {
  body: RGB;
  light: RGB;
  shade: RGB;
}
const FAR: DuneStyle = { body: hex(0xb8643a), light: hex(0xd98a52), shade: hex(0x9a5034) };
const MID: DuneStyle = { body: hex(0x8a4128), light: hex(0xb05a32), shade: hex(0x6e3220) };
/** Chão em que a caravana pisa: entre as dunas do meio e as da frente. */
const TRAIL: DuneStyle = { body: hex(0x74361f), light: hex(0xa45a30), shade: hex(0x5e2a1c) };
const TRAIL_ROXO: DuneStyle = { body: hex(0x4c1440), light: hex(0xc8486a), shade: hex(0x3a0f33) };

/**
 * Altura do chão da caravana (a crista da faixa de areia em que ela pisa), em pixels da arte.
 * Exportada para a cena pôr cada animal exatamente em cima da areia.
 */
export function trailY(x: number, width: number, height: number): number {
  const t = x / width;
  return height * 0.85 + Math.sin(t * Math.PI * 2 * 0.9 + 0.6) * height * 0.012 + Math.sin(t * Math.PI * 2 * 2.3 + 1.9) * height * 0.005;
}

const NEAR: DuneStyle = { body: hex(0x5e2a1c), light: hex(0x7c3a22), shade: hex(0x461e15) };
/** Dunas roxas, para combinar com o cenário de dunas do PixelLab. */
const MID_ROXO: DuneStyle = { body: hex(0x5c1a4c), light: hex(0xd8506e), shade: hex(0x45133a) };
const NEAR_ROXO: DuneStyle = { body: hex(0x3c0f34), light: hex(0xb8405e), shade: hex(0x2c0a26) };

export interface Backdrop {
  width: number;
  height: number;
  /** Céu, sol, nuvens, ruínas, dunas distantes e do meio. Opaco. */
  back: Uint8ClampedArray;
  /** Só as dunas da frente; o resto é transparente. */
  front: Uint8ClampedArray;
}

/** Gerador pseudoaleatório fixo, para o cenário sair sempre igual. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function duneY(x: number, width: number, base: number, amp: number, seed: number): number {
  const t = x / width;
  return base + Math.sin(t * Math.PI * 2 * 1.3 + seed) * amp + Math.sin(t * Math.PI * 2 * 3.1 + seed * 2) * amp * 0.35;
}

/**
 * `onlyDunes`: pinta só as dunas do meio (no fundo, o resto transparente) e as da frente,
 * para ficarem por cima de outra arte de céu (a do PixelLab).
 */
export function paintBackdrop(width: number, height: number, onlyDunes = false): Backdrop {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const back = new Uint8ClampedArray(w * h * 4);
  const front = new Uint8ClampedArray(w * h * 4);
  const put = (buf: Uint8ClampedArray, x: number, y: number, c: RGB) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 4;
    buf[i] = c[0];
    buf[i + 1] = c[1];
    buf[i + 2] = c[2];
    buf[i + 3] = 255;
  };
  const get = (x: number, y: number): RGB => {
    const i = (y * w + x) * 4;
    return [back[i], back[i + 1], back[i + 2]];
  };

  const horizon = h * 0.66;
  const farBase = h * 0.62;
  const farAmp = h * 0.03;
  const farSeed = 1.7;

  if (!onlyDunes) paintSky();
  function paintSky() {
  // Céu: faixas de cor com pontilhado na passagem de uma para a outra.
  for (let y = 0; y < h; y++) {
    const f = Math.min(1, y / horizon) * (SKY.length - 1);
    const i = Math.floor(f);
    const frac = f - i;
    for (let x = 0; x < w; x++) {
      const k = frac > bayer(x, y) ? Math.min(i + 1, SKY.length - 1) : i;
      put(back, x, y, SKY[k]);
    }
  }

  // Sol: anéis de brilho, disco em três tons e faixas cortando a metade de baixo.
  const cx = w * 0.72;
  const cy = h * 0.5;
  const r = Math.max(10, Math.min(w, h) * 0.09);
  const glowR = r * 1.9;
  const stripeStart = cy + r * 0.2;
  const period = Math.max(4, Math.round(r / 4.5));
  for (let y = Math.floor(cy - glowR); y <= Math.ceil(cy + glowR); y++) {
    for (let x = Math.floor(cx - glowR); x <= Math.ceil(cx + glowR); x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d < r) {
        if (y >= stripeStart) {
          const rel = (y - stripeStart) / (r * 0.8);
          const gap = Math.min(period - 1, Math.floor(1 + rel * (period - 1)));
          if ((Math.floor(y - stripeStart) % period) < gap - 0) {
            // faixa recortada: aparece o brilho por trás
            put(back, x, y, mix(get(x, y), GLOW, 0.45));
            continue;
          }
        }
        const t = (y - (cy - r)) / (2 * r);
        const f = t * 2;
        const c = f < 1 ? (f > bayer(x, y) ? SUN_MID : SUN_TOP) : f - 1 > bayer(x, y) ? SUN_LOW : SUN_MID;
        put(back, x, y, c);
      } else if (d < glowR) {
        const g = 1 - (d - r) / (glowR - r);
        const level = g * 3;
        const step = Math.floor(level) + (level % 1 > bayer(x, y) ? 1 : 0);
        if (step > 0) put(back, x, y, mix(get(x, y), GLOW, step * 0.16));
      }
    }
  }

  // Nuvens finas e compridas, iluminadas por baixo pelo sol.
  const clouds = [
    { x: 0.12, y: 0.47, len: 0.09, th: 3 },
    { x: 0.2, y: 0.58, len: 0.06, th: 2 },
    { x: 0.86, y: 0.36, len: 0.08, th: 2.5 },
    { x: 0.7, y: 0.66, len: 0.1, th: 2 },
  ];
  for (const c of clouds) {
    const ccx = c.x * w;
    const ccy = c.y * horizon;
    const len = c.len * w;
    const th = Math.max(1.5, c.th * (h / 300));
    for (let y = Math.floor(ccy - th); y <= Math.ceil(ccy + th); y++) {
      const dy = (y + 0.5 - ccy) / th;
      if (Math.abs(dy) > 1) continue;
      const half = len * Math.sqrt(1 - dy * dy) * (1 - 0.25 * Math.abs(dy));
      const lit = dy > 0.35;
      const top = dy < -0.35;
      for (let x = Math.floor(ccx - half); x <= Math.ceil(ccx + half); x++) {
        if (x < 0 || x >= w || y < 0 || y >= h) continue;
        // Pontas esfiapadas.
        const edge = Math.abs(x + 0.5 - ccx) / half;
        if (edge > 0.8 && edge - 0.8 > bayer(x, y) * 0.2) continue;
        put(back, x, y, lit ? CLOUD_LIT : top ? CLOUD_TOP : CLOUD_MID);
      }
    }
  }

  // Ruínas no horizonte: prédios quebrados, postes tortos e a carcaça de um ônibus.
  // São pintadas antes das dunas distantes, que cobrem a base (ficam meio enterradas).
  const unit = Math.max(1, Math.round(h / 150));
  const ground = (x: number) => duneY(x, w, farBase, farAmp, farSeed);
  const rand = rng(1234);

  const building = (fx: number, bw: number, bh: number) => {
    const x0 = Math.round(fx * w);
    const base = Math.round(ground(x0 + bw / 2)) + 3 * unit;
    let top = base - bh;
    for (let x = x0; x < x0 + bw; x++) {
      // Topo quebrado em degraus.
      if (rand() < 0.35) top = Math.max(base - bh - 2 * unit, Math.min(base - bh * 0.55, top + Math.round((rand() - 0.45) * 3 * unit)));
      for (let y = top; y < base; y++) {
        const wx = x - x0;
        const wy = y - top;
        const window = wx % (3 * unit) === unit && wy % (4 * unit) >= unit && wy % (4 * unit) < 2 * unit && wx > 0 && wx < bw - 1;
        put(back, x, y, window && (x * 7 + y * 3) % 5 !== 0 ? RUIN_LIT : RUIN);
      }
    }
  };
  building(0.05, 9 * unit, 18 * unit);
  building(0.09, 6 * unit, 11 * unit);
  building(0.155, 7 * unit, 24 * unit);
  building(0.885, 8 * unit, 15 * unit);
  building(0.93, 6 * unit, 21 * unit);

  // Postes inclinados com o fio caído entre eles.
  const poles: [number, number][] = [];
  for (let i = 0; i < 4; i++) {
    const px = Math.round((0.205 + i * 0.035) * w);
    const tilt = [0.12, -0.08, 0.22, 0.35][i];
    const ph = (14 - i) * unit;
    const base = Math.round(ground(px)) + 2 * unit;
    for (let k = 0; k < ph; k++) {
      const x = px + Math.round(k * tilt);
      for (let t = 0; t < unit; t++) put(back, x + t, base - k, RUIN);
    }
    const tx = px + Math.round(ph * tilt);
    const ty = base - ph;
    for (let k = -2 * unit; k <= 2 * unit; k++) for (let t = 0; t < unit; t++) put(back, tx + k, ty + t, RUIN);
    poles.push([tx, ty]);
  }
  for (let i = 0; i + 1 < poles.length; i++) {
    const [ax, ay] = poles[i];
    const [bx, by] = poles[i + 1];
    for (let x = ax; x <= bx; x++) {
      const t = (x - ax) / Math.max(1, bx - ax);
      const y = Math.round(ay + (by - ay) * t + Math.sin(t * Math.PI) * 3 * unit);
      put(back, x, y, RUIN);
    }
  }

  // Ônibus tombado, meio enterrado.
  {
    const bx = Math.round(0.6 * w);
    const bw = 24 * unit;
    const bh = 8 * unit;
    for (let x = 0; x < bw; x++) {
      const base = Math.round(ground(bx + x)) + 3 * unit - Math.round(x * 0.12);
      for (let y = 0; y < bh; y++) {
        const window = y >= 2 * unit && y < 4 * unit && x % (4 * unit) >= unit && x > 2 * unit && x < bw - 2 * unit;
        put(back, bx + x, base - bh + y, window ? RUIN_LIT : RUIN);
      }
    }
  }

  }

  // Dunas: crista clara do lado do sol (à direita) e sombra pontilhada do lado oposto.
  const dune = (buf: Uint8ClampedArray, base: number, amp: number, seed: number, style: DuneStyle, ground?: (x: number) => number) => {
    const surface = ground ?? ((x: number) => duneY(x, w, base, amp, seed));
    const depthLight = Math.max(3, Math.round(h / 90));
    const depthShade = Math.max(6, Math.round(h / 45));
    for (let x = 0; x < w; x++) {
      const top = Math.round(surface(x));
      const slope = (surface(x + 1) - surface(x - 1)) / 2;
      const facing = Math.max(-1, Math.min(1, slope * 3));
      for (let y = Math.max(0, top); y < h; y++) {
        const depth = y - top;
        let c = style.body;
        if (depth === 0) c = facing > -0.15 ? style.light : style.body;
        else if (facing > 0 && depth < depthLight) {
          if (facing * (1 - depth / depthLight) > bayer(x, y)) c = style.light;
        } else if (facing < 0 && depth < depthShade) {
          if (-facing * (1 - depth / depthShade) > bayer(x, y)) c = style.shade;
        }
        put(buf, x, y, c);
      }
    }
  };
  if (!onlyDunes) dune(back, farBase, farAmp, farSeed, FAR);
  dune(back, h * 0.78, h * 0.04, 0.4, onlyDunes ? MID_ROXO : MID);
  dune(back, 0, 0, 0, onlyDunes ? TRAIL_ROXO : TRAIL, (x) => trailY(x, w, h));
  dune(front, h * 0.9, h * 0.03, 2.9, onlyDunes ? NEAR_ROXO : NEAR);

  return { width: w, height: h, back, front };
}
