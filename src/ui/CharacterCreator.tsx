import { useEffect, useRef, useState } from 'react';
import {
  CLOTH_COLORS,
  HAIR_COLORS,
  SKIN_TONES,
  cycleOption,
  defaultAppearance,
  randomAppearance,
  type Appearance,
  type BodyCatalog,
  type BodyType,
} from '../game/characters/appearance';
import { CharacterSprites, DIRECTIONS8, type Direction8 } from '../game/characters/sprites';

const OPTION_LABELS: Record<string, string> = {
  curto: 'Curto',
  rabo: 'Rabo de cavalo',
};
const label = (id: string | null, none: string) => (id ? (OPTION_LABELS[id] ?? id) : none);

const ANIMS = [
  { id: 'parado', label: 'Parado' },
  { id: 'andando', label: 'Andando' },
];
const FPS = 8;
const PREVIEW_W = 320;
const PREVIEW_H = 380;
/** Pixels de tela (CSS) por pixel da arte na pré-visualização. */
const PREVIEW_SCALE = 4;
const EMPTY: BodyCatalog = { hair: [], beard: [] };

interface Props {
  onConfirm: (appearance: Appearance) => void;
  onCancel: () => void;
  /** Permite injetar as folhas de sprite (testes); por padrão carrega de /sprites/personagens. */
  loadSprites?: () => Promise<CharacterSprites>;
}

/** Desenha num canvas a cada quadro; `paint` recebe o contexto e o número do quadro. */
function useAnimatedCanvas(paint: (ctx: CanvasRenderingContext2D, frame: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  const paintRef = useRef(paint);
  paintRef.current = paint;
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const ctx = ref.current?.getContext('2d');
      if (ctx) paintRef.current(ctx, Math.floor(((now - start) / 1000) * FPS));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return ref;
}

function Swatches({ name, colors, value, onChange }: { name: string; colors: string[]; value: string; onChange: (c: string) => void }) {
  return (
    <div className="creator-row">
      <span className="creator-label">{name}</span>
      <div className="swatches" role="radiogroup" aria-label={name}>
        {colors.map((c) => (
          <button
            key={c}
            role="radio"
            aria-checked={c === value}
            aria-label={c}
            className={'swatch' + (c === value ? ' selected' : '')}
            style={{ background: c }}
            onClick={() => onChange(c)}
          />
        ))}
      </div>
    </div>
  );
}

function Cycler({
  name,
  value,
  onPrev,
  onNext,
  disabled = false,
}: {
  name: string;
  value: string;
  onPrev: () => void;
  onNext: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="creator-row">
      <span className="creator-label">{name}</span>
      <div className="cycler">
        <button className="menu-button small" aria-label={`${name} anterior`} onClick={onPrev} disabled={disabled}>
          ‹
        </button>
        <span className="cycler-value">{value}</span>
        <button className="menu-button small" aria-label={`Próximo ${name.toLowerCase()}`} onClick={onNext} disabled={disabled}>
          ›
        </button>
      </div>
    </div>
  );
}

export function CharacterCreator({ onConfirm, onCancel, loadSprites = () => CharacterSprites.load() }: Props) {
  const [sprites, setSprites] = useState<CharacterSprites | null>(null);
  const [error, setError] = useState(false);
  const [appearance, setAppearance] = useState<Appearance>(() => defaultAppearance('masculino', EMPTY));
  const [dirIndex, setDirIndex] = useState(0);
  const [anim, setAnim] = useState('parado');

  const catalogs = (s: CharacterSprites | null): Record<BodyType, BodyCatalog> => ({
    masculino: s?.catalog('masculino') ?? EMPTY,
    feminino: s?.catalog('feminino') ?? EMPTY,
  });

  useEffect(() => {
    let alive = true;
    loadSprites()
      .then((s) => {
        if (!alive) return;
        setSprites(s);
        setAppearance(defaultAppearance('masculino', s.catalog('masculino')));
      })
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const catalog = catalogs(sprites)[appearance.body];
  const set = (patch: Partial<Appearance>) => setAppearance((a) => ({ ...a, ...patch }));
  const setBody = (body: BodyType) => {
    const cat = catalogs(sprites)[body];
    setAppearance((a) => ({ ...a, body, hair: cat.hair[0] ?? null, beard: null }));
  };
  const dir: Direction8 = DIRECTIONS8[dirIndex];

  const preview = useAnimatedCanvas((ctx, frame) => {
    // O canvas usa os pixels reais da tela (devicePixelRatio) e o sprite é ampliado por um
    // número inteiro de pixels reais. Assim cada pixel da arte vira um quadrado do mesmo tamanho,
    // sem o navegador esticar a imagem (o que deixava pixels de larguras diferentes).
    const dpr = window.devicePixelRatio || 1;
    const canvas = ctx.canvas;
    const w = Math.round(PREVIEW_W * dpr);
    const h = Math.round(PREVIEW_H * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const scale = Math.max(1, Math.round(PREVIEW_SCALE * dpr));
    const footY = h - Math.round(34 * dpr);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(42, 26, 20, 0.35)';
    ctx.beginPath();
    ctx.ellipse(w / 2 + 2 * scale, footY, 12 * scale, 3 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    sprites?.draw(ctx, appearance, anim, dir, frame, Math.round(w / 2), footY, scale);
  });

  return (
    <section className="panel creator" aria-label="Criar personagem">
      <h2>Criar personagem</h2>
      <div className="creator-body">
        <div className="creator-preview">
          <canvas ref={preview} className="preview-canvas" style={{ width: PREVIEW_W, height: PREVIEW_H }} />
          {!sprites && <p className="muted">{error ? 'Não foi possível carregar os sprites.' : 'Carregando…'}</p>}
          <div className="preview-controls">
            <button className="menu-button small" aria-label="Girar para a esquerda" onClick={() => setDirIndex((i) => (i + 7) % 8)}>
              ⟲
            </button>
            {ANIMS.map((a) => (
              <button
                key={a.id}
                className={'menu-button small' + (anim === a.id ? ' active' : '')}
                aria-pressed={anim === a.id}
                onClick={() => setAnim(a.id)}
              >
                {a.label}
              </button>
            ))}
            <button className="menu-button small" aria-label="Girar para a direita" onClick={() => setDirIndex((i) => (i + 1) % 8)}>
              ⟳
            </button>
          </div>
        </div>

        <div className="creator-options">
          <div className="creator-row">
            <span className="creator-label">Corpo</span>
            <div className="cycler">
              {(['masculino', 'feminino'] as const).map((b) => (
                <button
                  key={b}
                  className={'menu-button small' + (appearance.body === b ? ' active' : '')}
                  aria-pressed={appearance.body === b}
                  onClick={() => setBody(b)}
                >
                  {b === 'masculino' ? 'Masculino' : 'Feminino'}
                </button>
              ))}
            </div>
          </div>
          <Cycler
            name="Cabelo"
            value={label(appearance.hair, 'Careca')}
            onPrev={() => set({ hair: cycleOption(catalog.hair, appearance.hair, -1) })}
            onNext={() => set({ hair: cycleOption(catalog.hair, appearance.hair, 1) })}
          />
          {/* A linha de barba fica sempre na tela para o layout não pular ao trocar de corpo. */}
          <Cycler
            name="Barba"
            value={appearance.body === 'masculino' ? label(appearance.beard, 'Sem barba') : '—'}
            disabled={appearance.body !== 'masculino'}
            onPrev={() => set({ beard: cycleOption(catalog.beard, appearance.beard, -1) })}
            onNext={() => set({ beard: cycleOption(catalog.beard, appearance.beard, 1) })}
          />
          <Swatches name="Pele" colors={SKIN_TONES} value={appearance.skin} onChange={(skin) => set({ skin })} />
          <Swatches name="Cor do cabelo" colors={HAIR_COLORS} value={appearance.hairColor} onChange={(hairColor) => set({ hairColor })} />
          <Swatches name="Camisa" colors={CLOTH_COLORS} value={appearance.shirtColor} onChange={(shirtColor) => set({ shirtColor })} />
          <Swatches name="Calça" colors={CLOTH_COLORS} value={appearance.pantsColor} onChange={(pantsColor) => set({ pantsColor })} />
        </div>
      </div>

      <div className="panel-actions">
        <button className="menu-button aleatorio" onClick={() => setAppearance(randomAppearance(catalogs(sprites)))}>
          Aleatório
        </button>
        <button className="menu-button" onClick={onCancel}>
          Voltar
        </button>
        <button className="menu-button" onClick={() => onConfirm(appearance)}>
          Começar jornada
        </button>
      </div>
    </section>
  );
}
