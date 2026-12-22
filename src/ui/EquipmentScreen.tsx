import { useEffect, useRef, useState } from 'react';
import { ATTRIBUTES, type AttributeId } from '../game/characters/attributes';
import { CharacterSprites, DIRECTIONS8, sharedCharacterSprites, type Direction8 } from '../game/characters/sprites';
import { SKILLS, STATUS, carryLimit, skillOf, statusOf } from '../game/characters/stats';
import { DRAWBACKS } from '../game/characters/traits';
import { EQUIP_SLOTS, cargoList, equipmentWeight, itemById, type EquipSlot, type Item } from '../game/items/items';
import type { WorldSession } from '../game/world/session';
import type { PlayerData } from '../save/saveManager';
import { HudButton } from './hudParts';

interface Props {
  session: WorldSession;
  onClose: () => void;
}

/** O que está marcado: um item da carga ou um campo do corpo. */
type Selection = { from: 'cargo'; id: string } | { from: 'slot'; slot: EquipSlot } | null;

/** Parte do quadro do personagem que o boneco mostra, em pixels da arte. */
const DOLL = { w: 74, h: 72, foot: 66 };
/** Retrato: só a cabeça e os ombros. */
const FACE = { w: 26, h: 24, foot: 61 };

const kg = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg`;
const attributeLabel = (id: AttributeId) => ATTRIBUTES.find((a) => a.id === id)!.label;
const slotLabel = (id: EquipSlot) => EQUIP_SLOTS.find((s) => s.id === id)!.label;

function ItemIcon({ item }: { item: Item }) {
  return <img className="item-icon" src={`${import.meta.env.BASE_URL}sprites/itens/${item.id}.png`} alt="" />;
}

/** Desenha o membro parado num canvas de pixels da arte; o CSS amplia. */
function Figure({ sprites, member, view, dir, className }: {
  sprites: CharacterSprites | null;
  member: PlayerData;
  view: { w: number; h: number; foot: number };
  dir: Direction8;
  className: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Sem lista de dependências: vestir muda o membro no lugar, e a tela só redesenha quando algo muda.
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx || !sprites) return;
    ctx.clearRect(0, 0, view.w, view.h);
    sprites.draw(ctx, member.appearance, 'parado', dir, 0, view.w / 2, view.foot, 1, member.equipment);
  });
  return <canvas ref={ref} className={className} width={view.w} height={view.h} aria-hidden />;
}

/** Coluna de atributos: status e atributos iniciais sempre à vista, perícias numa lista que rola. */
function Stats({ member }: { member: PlayerData }) {
  // A especialidade vem no topo da lista, em destaque.
  const skills = [...SKILLS].sort((a, b) => Number(b.id === member.specialty) - Number(a.id === member.specialty));
  const drawback = DRAWBACKS.find((d) => d.id === member.drawback);
  return (
    <section className="equip-panel equip-stats" aria-label="Atributos">
      <h3>Atributos</h3>
      <div>
        {STATUS.map((s) => {
          const { now, max } = statusOf(member, s.id);
          return (
            <div key={s.id} className="equip-status" title={s.hint}>
              <div className="camp-row">
                <span>{s.label}</span>
                <span className="num">
                  {now}/{max}
                </span>
              </div>
              <div className="equip-bar">
                <div className={`fill-${s.id}`} style={{ width: `${max > 0 ? (now / max) * 100 : 0}%` }} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="equip-attributes">
        {ATTRIBUTES.map((a) => (
          <div key={a.id} className="camp-row" title={a.hint}>
            <span>{a.label}</span>
            <span className="num">{member.attributes[a.id]}</span>
          </div>
        ))}
      </div>
      {drawback && (
        <div className="camp-row equip-drawback" title={drawback.hint}>
          <span>Desvantagem</span>
          <span className="num">{drawback.label}</span>
        </div>
      )}
      <h4>Perícias</h4>
      <div className="equip-scroll equip-skills" tabIndex={0} role="group" aria-label="Perícias">
        {skills.map((s) => (
          <div key={s.id} className={`camp-row${s.id === member.specialty ? ' specialty' : ''}`} title={`${s.id === member.specialty ? 'Especialidade · ' : ''}${attributeLabel(s.main)} (principal) e ${attributeLabel(s.second)}`}>
            <span>{s.label}</span>
            <span className="num">{skillOf(member, s.id)}</span>
          </div>
        ))}
      </div>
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
  const cargo = cargoList(session.items, filter);

  const selected = selection && itemById(selection.from === 'cargo' ? selection.id : worn[selection.slot]);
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
    if (item && session.equip(memberIndex, id)) setSelection({ from: 'slot', slot: item.slot });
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
            <Figure sprites={sprites} member={member} view={DOLL} dir={DIRECTIONS8[dirIndex]} className="equip-figure" />
            <div className="equip-turn">
              <HudButton title="Girar para a esquerda" className="small" onClick={() => turn(-1)}>
                ‹
              </HudButton>
              <span className={equipmentWeight(worn) > carryLimit(member) ? 'short' : undefined} title="Carga pessoal = 10 + 3 × Vigor">
                Peso {equipmentWeight(worn).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}/{kg(carryLimit(member))}
              </span>
              <HudButton title="Girar para a direita" className="small" onClick={() => turn(1)}>
                ›
              </HudButton>
            </div>
          </div>
          {slots('right')}
        </div>
      </section>

      <Stats member={member} />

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
