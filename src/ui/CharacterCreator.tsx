import { useEffect, useRef, useState } from 'react';
import { SHADOW_INNER_ALPHA, SHADOW_OUTER_ALPHA, ellipseSpans, innerSpans } from '../game/shadow';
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
import {
  ATTRIBUTES,
  NAME_MAX_LENGTH,
  changeAttribute,
  pointsLeft,
  randomAttributes,
  randomName,
  startingAttributes,
  type AttributeId,
  type Attributes,
} from '../game/characters/attributes';
import { SKILLS, type SkillId } from '../game/characters/stats';
import { AttributeName } from './hudParts';
import { DRAWBACKS, SPECIALTY_BONUS, type DrawbackId } from '../game/characters/traits';
import { CharacterSprites, DIRECTIONS8, type Direction8 } from '../game/characters/sprites';

/** O que a criação de personagem entrega ao começar o jogo. */
export interface PlayerCharacter {
  name: string;
  appearance: Appearance;
  attributes: Attributes;
  specialty?: SkillId;
  drawback?: DrawbackId;
}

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
  onConfirm: (player: PlayerCharacter) => void;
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

const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/** Lista de escolha única, em que também dá para ficar sem nada. */
function Choice<T extends string>({ name, options, value, onChange }: {
  name: string;
  options: readonly { id: T; label: string }[];
  value: T | undefined;
  onChange: (id: T | undefined) => void;
}) {
  return (
    <label className="trait">
      <span className="creator-label">{name}</span>
      <select className="text-input" value={value ?? ''} onChange={(e) => onChange((e.target.value || undefined) as T | undefined)}>
        <option value="">Nenhuma</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Sombra de contato em pixels do sprite (cada um vira um quadrado de `scale` pixels). */
function drawPixelShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, scale: number) {
  const x0 = cx - Math.round(w / 2) * scale;
  const y0 = cy - Math.round(h / 2) * scale;
  const paint = (alpha: number, spans: ReturnType<typeof ellipseSpans>) => {
    ctx.fillStyle = `rgba(42, 26, 20, ${alpha})`;
    for (const r of spans) ctx.fillRect(x0 + r.x * scale, y0 + r.y * scale, r.w * scale, scale);
  };
  paint(SHADOW_OUTER_ALPHA, ellipseSpans(w, h));
  paint(SHADOW_INNER_ALPHA, innerSpans(w, h));
}

export function CharacterCreator({ onConfirm, onCancel, loadSprites = () => CharacterSprites.load() }: Props) {
  const [sprites, setSprites] = useState<CharacterSprites | null>(null);
  const [error, setError] = useState(false);
  const [appearance, setAppearance] = useState<Appearance>(() => defaultAppearance('masculino', EMPTY));
  const [dirIndex, setDirIndex] = useState(0);
  const [anim, setAnim] = useState('parado');
  const [name, setName] = useState(() => randomName('masculino'));
  const [attributes, setAttributes] = useState<Attributes>(startingAttributes);
  const [specialty, setSpecialty] = useState<SkillId>();
  const [drawback, setDrawback] = useState<DrawbackId>();
  const [hintId, setHintId] = useState<AttributeId>(ATTRIBUTES[0].id);
  const left = pointsLeft(attributes);
  const trimmedName = name.trim();
  const blocker = !trimmedName
    ? 'Dê um nome ao personagem.'
    : left > 0
      ? `Distribua os ${left} pontos restantes.`
      : specialty && !drawback
        ? 'A especialidade exige uma desvantagem.'
        : null;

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
    drawPixelShadow(ctx, Math.round(w / 2) + 2 * scale, footY, 26, 7, scale);
    sprites?.draw(ctx, appearance, anim, dir, frame, Math.round(w / 2), footY, scale);
  });

  return (
    <section className="panel creator" aria-label="Criar personagem">
      <h2>Criar personagem</h2>
      <div className="creator-body">
        <div className="creator-preview">
          {/* O aviso fica por cima do quadro: se ocupasse espaço, o painel encolheria ao terminar de carregar. */}
          <div className="preview-frame">
            <canvas ref={preview} className="preview-canvas" style={{ width: PREVIEW_W, height: PREVIEW_H }} />
            {!sprites && <p className="preview-status">{error ? 'Não foi possível carregar os sprites.' : 'Carregando…'}</p>}
          </div>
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
          <div className="traits">
            <Choice name="Especialidade" options={SKILLS} value={specialty} onChange={setSpecialty} />
            <Choice name="Desvantagem" options={DRAWBACKS} value={drawback} onChange={setDrawback} />
          </div>
          <p className="attribute-hint">
            {[specialty && `+${SPECIALTY_BONUS} em ${SKILLS.find((s) => s.id === specialty)!.label}.`, DRAWBACKS.find((d) => d.id === drawback)?.hint]
              .filter(Boolean)
              .join(' ') || `A especialidade dá +${SPECIALTY_BONUS} em uma perícia e exige uma desvantagem.`}
          </p>
        </div>

        <div className="creator-options">
          <div className="creator-row">
            <label className="creator-label" htmlFor="creator-name">
              Nome
            </label>
            <div className="name-field">
              <input
                id="creator-name"
                className="text-input"
                value={name}
                maxLength={NAME_MAX_LENGTH}
                onChange={(e) => setName(e.target.value)}
              />
              <button className="menu-button small" onClick={() => setName(randomName(appearance.body))}>
                Nome aleatório
              </button>
            </div>
          </div>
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

          <section className="attributes" aria-label="Atributos">
            <div className="attributes-head">
              <span className="creator-label">Atributos</span>
              <span className="points" aria-live="polite">
                Pontos disponíveis: <strong>{left}</strong>
              </span>
              <button className="menu-button small" onClick={() => setAttributes(randomAttributes())}>
                Atributos aleatórios
              </button>
            </div>
            <div className="attributes-grid">
              {ATTRIBUTES.map((a) => (
                <div key={a.id} className="attribute" title={a.hint} onMouseEnter={() => setHintId(a.id)}>
                  <AttributeName id={a.id} className="attribute-label" />
                  <button
                    className="menu-button small"
                    aria-label={`Diminuir ${a.label}`}
                    onClick={() => {
                      setHintId(a.id);
                      setAttributes((v) => changeAttribute(v, a.id, -1));
                    }}
                  >
                    ‹
                  </button>
                  <span className="attribute-value" aria-label={a.label}>
                    {attributes[a.id]}
                  </span>
                  <button
                    className="menu-button small"
                    aria-label={`Aumentar ${a.label}`}
                    onClick={() => {
                      setHintId(a.id);
                      setAttributes((v) => changeAttribute(v, a.id, 1));
                    }}
                  >
                    ›
                  </button>
                </div>
              ))}
            </div>
            <p className="attribute-hint">{ATTRIBUTES.find((a) => a.id === hintId)?.hint}</p>
          </section>
        </div>
      </div>

      <div className="panel-actions">
        <button
          className="menu-button aleatorio"
          onClick={() => {
            const a = randomAppearance(catalogs(sprites));
            setAppearance(a);
            setName(randomName(a.body));
            setAttributes(randomAttributes());
            setSpecialty(pick(SKILLS).id);
            setDrawback(pick(DRAWBACKS).id);
          }}
        >
          Personagem aleatório
        </button>
        {blocker && <span className="blocker">{blocker}</span>}
        <button className="menu-button" onClick={onCancel}>
          Voltar
        </button>
        <button
          className="menu-button"
          disabled={blocker !== null}
          onClick={() => onConfirm({ name: trimmedName, appearance, attributes, specialty, drawback })}
        >
          Começar jornada
        </button>
      </div>
    </section>
  );
}
