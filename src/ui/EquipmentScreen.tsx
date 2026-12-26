import { useEffect, useRef, useState } from 'react';
import { ATTRIBUTES, type AttributeId } from '../game/characters/attributes';
import { CharacterSprites, DIRECTIONS8, sharedCharacterSprites, type Direction8 } from '../game/characters/sprites';
import {
  canRaiseAttribute,
  canRaiseSkill,
  changeDraft,
  emptyAllocation,
  levelOf,
  pointsAvailable,
  withAllocation,
  xpForLevel,
  type Allocation,
} from '../game/characters/progress';
import { SKILLS, STATUS, carryLimit, overloadAp, skillOf, statusOf, type SkillId } from '../game/characters/stats';
import { DRAWBACKS } from '../game/characters/traits';
import { EQUIP_SLOTS, cargoList, equipmentWeight, fitsBody, itemById, wearable, type EquipSlot, type Item } from '../game/items/items';
import type { WorldSession } from '../game/world/session';
import type { PlayerData } from '../save/saveManager';
import { isSmallArt } from './productArt';
import { AttributeName, HudButton, SkillAttributes } from './hudParts';

interface Props {
  session: WorldSession;
  onClose: () => void;
}

/** O que está marcado: um item da carga ou um campo do corpo. */
type Selection = { from: 'cargo'; id: string } | { from: 'slot'; slot: EquipSlot } | null;

/** Parte do quadro do personagem que o boneco mostra, em pixels da arte. */
const DOLL = { w: 82, h: 72, foot: 66 };
/** Retrato: só a cabeça e os ombros. */
const FACE = { w: 26, h: 24, foot: 61 };

const kg = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg`;
const attributeLabel = (id: AttributeId) => ATTRIBUTES.find((a) => a.id === id)!.label;
const slotLabel = (id: EquipSlot) => EQUIP_SLOTS.find((s) => s.id === id)!.label;

function ItemIcon({ item }: { item: Item }) {
  return <img className={`item-icon${isSmallArt(item.id) ? '' : ' smooth'}`} src={`${import.meta.env.BASE_URL}sprites/itens/${item.id}.png`} alt="" />;
}

/** Quadros por segundo da respiração, como no acampamento. */
const BREATH_FPS = 6;

/** Desenha o membro num canvas de pixels da arte (o CSS amplia); com `breathing`, na animação de parado. */
function Figure({ sprites, member, view, dir, className, breathing = false }: {
  sprites: CharacterSprites | null;
  member: PlayerData;
  view: { w: number; h: number; foot: number };
  dir: Direction8;
  className: string;
  breathing?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Sem lista de dependências: vestir muda o membro no lugar, e a tela só refaz isto quando algo muda.
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx || !sprites) return;
    const paint = () => {
      const frame = breathing ? Math.floor((performance.now() / 1000) * BREATH_FPS) : 0;
      ctx.clearRect(0, 0, view.w, view.h);
      sprites.draw(ctx, member.appearance, sprites.pose(member.appearance.body, 'parado', member.equipment), dir, frame, view.w / 2, view.foot, 1, member.equipment);
    };
    paint();
    if (!breathing) return;
    const timer = setInterval(paint, 1000 / BREATH_FPS);
    return () => clearInterval(timer);
  });
  return <canvas ref={ref} className={className} width={view.w} height={view.h} aria-hidden />;
}

/** Botões de tirar e pôr um ponto, ao lado do valor. */
function PointButtons({ label, value, changed, canAdd, onChange }: {
  label: string;
  value: number;
  changed: boolean;
  canAdd: boolean;
  onChange: (step: 1 | -1) => void;
}) {
  return (
    <span className="points-edit">
      <button aria-label={`Tirar ponto de ${label}`} disabled={!changed} onClick={() => onChange(-1)}>
        −
      </button>
      <span className={`num${changed ? ' changed' : ''}`}>{value}</span>
      <button aria-label={`Pôr ponto em ${label}`} disabled={!canAdd} onClick={() => onChange(1)}>
        +
      </button>
    </span>
  );
}

/**
 * Coluna de atributos: nível, status e atributos iniciais sempre à vista, perícias numa lista que rola.
 * Com pontos de nível sobrando, ela vira a tela de distribuir: nada muda no membro até confirmar.
 */
function Stats({ member, onDistribute }: { member: PlayerData; onDistribute: (draft: Allocation) => void }) {
  const [draft, setDraft] = useState<Allocation | null>(null);
  const shown = draft ? withAllocation(member, draft) : member;
  const left = pointsAvailable(member, draft ?? undefined);
  const drawback = DRAWBACKS.find((d) => d.id === member.drawback);
  // A especialidade vem no topo da lista, em destaque.
  const skills = [...SKILLS].sort((a, b) => Number(b.id === member.specialty) - Number(a.id === member.specialty));
  const level = levelOf(member);
  const base = xpForLevel(level);
  const into = (member.xp ?? 0) - base;
  const need = xpForLevel(level + 1) - base;
  const change = (kind: 'attributes' | 'skills', id: AttributeId | SkillId) => (step: 1 | -1) =>
    setDraft((d) => d && changeDraft(member, d, kind, id, step));

  return (
    <section className={`equip-panel equip-stats${draft ? ' distributing' : ''}`} aria-label="Atributos">
      <h3>{draft ? 'Distribuir pontos' : 'Atributos'}</h3>
      <div className="stat-block">
        <div className="equip-status" title="Experiência para o próximo nível">
          <div className="camp-row">
            <span>Nível {level}</span>
            <span className="num">
              {into}/{need} XP
            </span>
          </div>
          <div className="equip-bar">
            <div className="fill-xp" style={{ width: `${(into / need) * 100}%` }} />
          </div>
        </div>
        {draft ? (
          <div aria-live="polite">
            <div className="camp-row">
              <span>Pontos de atributo</span>
              <span className="num">{left.attribute}</span>
            </div>
            <div className="camp-row">
              <span>Pontos de perícia</span>
              <span className="num">{left.skill}</span>
            </div>
          </div>
        ) : (
          (left.attribute > 0 || left.skill > 0) && (
            <HudButton title="Distribuir os pontos de nível" onClick={() => setDraft(emptyAllocation())}>
              Distribuir pontos
            </HudButton>
          )
        )}
        {!draft && (
          <div>
            {STATUS.map((s) => {
              const { now, max } = statusOf(member, s.id);
              return (
                <div key={s.id} className="equip-status" title={s.hint}>
                  <div className="camp-row">
                    <span>{s.label}</span>
                    <span className="num">
                      {Math.round(now)}/{max}
                    </span>
                  </div>
                  <div className="equip-bar">
                    <div className={`fill-${s.id}`} style={{ width: `${max > 0 ? (now / max) * 100 : 0}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="stat-block">
        <div className="equip-attributes">
          {ATTRIBUTES.map((a) => (
            <div key={a.id} className="camp-row" title={a.hint}>
              <AttributeName id={a.id} />
              {draft ? (
                <PointButtons
                  label={a.label}
                  value={shown.attributes[a.id]}
                  changed={!!draft.attributes[a.id]}
                  canAdd={canRaiseAttribute(member, draft, a.id)}
                  onChange={change('attributes', a.id)}
                />
              ) : (
                <span className="num">{member.attributes[a.id]}</span>
              )}
            </div>
          ))}
        </div>
        {drawback && !draft && (
          <div className="camp-row equip-drawback" title={drawback.hint}>
            <span>Desvantagem</span>
            <span className="num">{drawback.label}</span>
          </div>
        )}
      </div>
      <div className="stat-block stat-skills">
        <h4>Perícias</h4>
        <div className="equip-scroll equip-skills" tabIndex={0} role="group" aria-label="Perícias">
          {skills.map((s) => (
            <div key={s.id} className={`camp-row${s.id === member.specialty ? ' specialty' : ''}`} title={`${s.id === member.specialty ? 'Especialidade · ' : ''}${attributeLabel(s.main)} (principal) e ${attributeLabel(s.second)}`}>
              <span>{s.label}</span>
              <SkillAttributes id={s.id} />
              {draft ? (
                <PointButtons
                  label={s.label}
                  value={skillOf(shown, s.id)}
                  changed={!!draft.skills[s.id]}
                  canAdd={canRaiseSkill(member, draft, s.id)}
                  onChange={change('skills', s.id)}
                />
              ) : (
                <span className="num">{skillOf(member, s.id)}</span>
              )}
            </div>
          ))}
        </div>
      </div>
      {draft && (
        <div className="points-actions">
          <HudButton title="Desistir sem gastar pontos" onClick={() => setDraft(null)}>
            Cancelar
          </HudButton>
          <HudButton
            title="Gravar os pontos distribuídos"
            onClick={() => {
              onDistribute(draft);
              setDraft(null);
            }}
          >
            Confirmar
          </HudButton>
        </div>
      )}
    </section>
  );
}

/**
 * Tela cheia de equipamento: membros à esquerda, o boneco com os campos no centro, os atributos
 * ao lado dele, os itens da carga à direita e, embaixo, os detalhes do que está marcado.
 */
export function EquipmentScreen({ session, onClose }: Props) {
  const [sprites, setSprites] = useState<CharacterSprites | null>(null);
  const [memberIndex, setMemberIndex] = useState(0);
  const [dirIndex, setDirIndex] = useState(0);
  const [selection, setSelection] = useState<Selection>(null);
  /** Campo marcado: a lista da carga mostra só o que serve nele. */
  const [filter, setFilter] = useState<EquipSlot | null>(null);

  useEffect(() => {
    let alive = true;
    sharedCharacterSprites()
      .then((s) => alive && setSprites(s))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const members = session.members;
  const member = members[memberIndex] ?? members[0];
  const worn = member.equipment ?? {};
  const overload = overloadAp(member);
  const cargo = cargoList(session.items, filter).filter(({ item }) => wearable(item) && fitsBody(item, member.appearance.body));

  const picked = selection && itemById(selection.from === 'cargo' ? selection.id : worn[selection.slot]);
  const selected = picked && wearable(picked) ? picked : undefined;
  /** Campo aceso: o marcado, ou aquele em que o item marcado da carga entra. */
  const activeSlot = selection?.from === 'slot' ? selection.slot : selected?.slot;

  const pickSlot = (slot: EquipSlot) => {
    setFilter(slot);
    setSelection({ from: 'slot', slot });
  };
  const showAll = () => {
    setFilter(null);
    setSelection(null);
  };
  const equip = (id: string) => {
    const item = itemById(id);
    if (item?.slot && session.equip(memberIndex, id)) setSelection({ from: 'slot', slot: item.slot });
  };
  const unequip = (slot: EquipSlot) => {
    session.unequip(memberIndex, slot);
  };
  const turn = (step: number) => setDirIndex((i) => (i + step + DIRECTIONS8.length) % DIRECTIONS8.length);

  const slots = (side: 'left' | 'right') => (
    <div className="equip-slots">
      {EQUIP_SLOTS.filter((s) => s.side === side).map((s) => {
        const item = itemById(worn[s.id]);
        return (
          <button
            key={s.id}
            className={`equip-slot${activeSlot === s.id ? ' on' : ''}`}
            aria-label={`${s.label}: ${item?.name ?? 'vazio'}`}
            aria-pressed={activeSlot === s.id}
            onClick={() => pickSlot(s.id)}
            onDoubleClick={() => unequip(s.id)}
          >
            <span className="item-box">{item && <ItemIcon item={item} />}</span>
            <span className="equip-slot-text">
              <strong>{s.label}</strong>
              <span>{item?.name ?? 'Vazio'}</span>
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="hud-plate equip-screen" role="dialog" aria-label="Equipamento">
      <div className="equip-top">
        <div className="hud-title game-menu-title">Equipamento</div>
        {import.meta.env.DEV && (
          <div className="dev-xp">
            Dev:
            {[100, 1000].map((n) => (
              <button key={n} title={`Dá ${n} de XP a ${member.name}, com o bônus de Astúcia`} onClick={() => session.addXp(memberIndex, n)}>
                +{n} XP
              </button>
            ))}
            <button title="Põe um de cada item na carga" onClick={() => session.devItems()}>
              +itens
            </button>
          </div>
        )}
        <HudButton title="Fechar (Esc)" onClick={onClose}>
          Fechar
        </HudButton>
      </div>

      <section className="equip-panel equip-members" aria-label="Membros">
        <h3>Membros</h3>
        <div className="equip-scroll">
          {members.map((m, i) => (
            <button key={i} className={`equip-member${m === member ? ' on' : ''}`} aria-pressed={m === member} onClick={() => setMemberIndex(i)}>
              <Figure sprites={sprites} member={m} view={FACE} dir="south" className="equip-face" />
              <span>{m.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="equip-panel equip-body" aria-label={member.name}>
        <h3>{member.name}</h3>
        <div className="equip-doll-row">
          {slots('left')}
          <div className="equip-doll">
            <Figure sprites={sprites} member={member} view={DOLL} dir={DIRECTIONS8[dirIndex]} className="equip-figure" breathing />
            <div className="equip-turn">
              <HudButton title="Girar para a esquerda" className="small" onClick={() => turn(-1)}>
                ‹
              </HudButton>
              <span className={overload ? 'short' : undefined} title="Carga pessoal = 10 + 3 × Vigor. Cada 10% acima dela tira 1 AP">
                Peso {equipmentWeight(worn).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}/{kg(carryLimit(member))}
                {overload > 0 && <small className="overload">−{overload} AP</small>}
              </span>
              <HudButton title="Girar para a direita" className="small" onClick={() => turn(1)}>
                ›
              </HudButton>
            </div>
          </div>
          {slots('right')}
        </div>
      </section>

      <Stats key={memberIndex} member={member} onDistribute={(draft) => session.distribute(memberIndex, draft)} />

      <section className="equip-panel equip-details" aria-label="Detalhes">
        {selected ? (
          <>
            <span className="item-box big">
              <ItemIcon item={selected} />
            </span>
            <div className="equip-details-text">
              <strong>{selected.name}</strong>
              <span>{selected.description}</span>
              <span className="equip-muted">
                {slotLabel(selected.slot)} · {kg(selected.weight)}
              </span>
            </div>
            {selection!.from === 'cargo' ? (
              <HudButton title="Equipar (ou dois cliques no item)" onClick={() => equip(selected.id)}>
                Equipar
              </HudButton>
            ) : (
              <HudButton title="Guardar na carga (ou dois cliques no campo)" onClick={() => unequip(selected.slot)}>
                Retirar
              </HudButton>
            )}
          </>
        ) : (
          <span className="equip-muted">
            {filter ? `${slotLabel(filter)}: vazio. Escolha um item da carga.` : 'Clique num campo do corpo ou num item da carga.'}
          </span>
        )}
      </section>

      <section className="equip-panel equip-cargo" aria-label="Itens na carga">
        <h3>{filter ? `Carga · ${slotLabel(filter)}` : 'Itens na carga'}</h3>
        <div className="equip-scroll equip-grid">
          {cargo.map(({ item, count }) => {
            const on = selection?.from === 'cargo' && selection.id === item.id;
            return (
              <button
                key={item.id}
                className={`equip-item${on ? ' on' : ''}`}
                aria-pressed={on}
                onClick={() => setSelection({ from: 'cargo', id: item.id })}
                onDoubleClick={() => equip(item.id)}
              >
                <span className="item-box big">
                  <ItemIcon item={item} />
                  {count > 1 && <span className="item-count">x{count}</span>}
                </span>
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>
        {!cargo.length && <p className="equip-muted">Nenhum item para este campo na carga.</p>}
        {filter && (
          <HudButton title="Mostrar todos os itens da carga" onClick={showAll}>
            Mostrar todos
          </HudButton>
        )}
      </section>
    </div>
  );
}
