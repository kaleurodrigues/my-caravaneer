import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { campLayout, type CampStationId } from '../game/camp/layout';
import { MAX_MEMBERS, MAX_TRANSPORTS, tentsFor } from '../game/camp/limits';
import { ATTRIBUTES } from '../game/characters/attributes';
import { CARAVAN_SKILLS, caravanSkill, gatheredPerDay, visionFactor } from '../game/characters/caravanSkills';
import { SKILLS } from '../game/characters/stats';
import { gameEvents } from '../game/events';
import type { WorldSession } from '../game/world/session';
import { CAMEL_PER_DAY } from '../game/world/supplies';
import { cargoList } from '../game/items/items';
import { EquipmentScreen } from './EquipmentScreen';
import { AttributeName, HudButton, Icon, RESOURCES, SkillAttributes } from './hudParts';

interface Props {
  session: WorldSession;
  /** Volta ao mapa-múndi. */
  onLeave: () => void;
}

const Pending = ({ children }: { children: ReactNode }) => <p className="camp-pending">{children}</p>;

const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

/** Perícias da caravana inteira, com o efeito das que já funcionam. */
function CaravanSkills({ session }: { session: WorldSession }) {
  const { food, hay } = gatheredPerDay(session.members);
  const effect: Partial<Record<string, string>> = {
    visao: `+${num((visionFactor(session.members) - 1) * 100)}% de visão`,
    caca: `${num(food)} kg de comida por dia`,
    coleta: `${num(hay)} kg de feno por dia`,
  };
  return (
    <>
      <div className="camp-row camp-head" title="O melhor membro conta inteiro, o segundo pela metade, o terceiro por um terço... Na visão vale só o melhor.">
        <span>Perícias da caravana</span>
      </div>
      {CARAVAN_SKILLS.map((id) => (
        <div className="camp-row skill-row" key={id}>
          <span>
            {SKILLS.find((s) => s.id === id)!.label}
            {effect[id] && <small className="skill-effect">{effect[id]}</small>}
          </span>
          <SkillAttributes id={id} />
          <span className="num">{num(caravanSkill(session.members, id))}</span>
        </div>
      ))}
    </>
  );
}

function Members({ session }: { session: WorldSession }) {
  const player = session.state.player;
  return (
    <>
      <div className="camp-row">
        <span>Membros</span>
        <span className="num">
          {session.crew} de {MAX_MEMBERS}
        </span>
      </div>
      <div className="camp-row">
        <span>Barracas</span>
        <span className="num">{tentsFor(session.crew)}</span>
      </div>
      <div className="camp-row camp-head">
        <span>{player?.name ?? 'Caravaneiro'}</span>
      </div>
      {player?.attributes &&
        ATTRIBUTES.map((a) => (
          <div className="camp-row" key={a.id} title={a.hint}>
            <AttributeName id={a.id} />
            <span className="num">{player.attributes[a.id]}</span>
          </div>
        ))}
      <CaravanSkills session={session} />
    </>
  );
}

function Cargo({ session }: { session: WorldSession }) {
  return (
    <>
      {RESOURCES.map((r) => (
        <div className="camp-row" key={r.key}>
          <span className="supply-name">
            <Icon name={r.icon} />
            {r.name}
          </span>
          <span className="num">{r.fmt(session.supplies[r.key])}</span>
        </div>
      ))}
      <div className="hud-divider" />
      {cargoList(session.items).map(({ item, count }) => (
        <div className="camp-row" key={item.id}>
          <span>{item.name}</span>
          <span className="num">{count}</span>
        </div>
      ))}
    </>
  );
}

function Transports({ session }: { session: WorldSession }) {
  const n = session.camels;
  return (
    <>
      <div className="camp-row">
        <span>Transportes</span>
        <span className="num">
          {n} de {MAX_TRANSPORTS}
        </span>
      </div>
      <div className="camp-row camp-head">
        <span>Camelos</span>
        <span className="num">{n}</span>
      </div>
      <div className="camp-row">
        <span>Feno por dia</span>
        <span className="num">{n * CAMEL_PER_DAY.hay} kg</span>
      </div>
      <div className="camp-row">
        <span>Água por dia</span>
        <span className="num">{n * CAMEL_PER_DAY.water} L</span>
      </div>
    </>
  );
}

/** Painéis pequenos; o equipamento tem uma tela inteira só dele. */
const CONTENT: Record<Exclude<CampStationId, 'equipamento'>, (p: { session: WorldSession }) => ReactNode> = {
  membros: Members,
  cargas: Cargo,
  transportes: Transports,
  oficina: () => <Pending>A fabricação de itens ainda vai ser feita.</Pending>,
  gerenciamento: () => <Pending>O gerenciamento ainda vai ser definido.</Pending>,
};

/** Interface do acampamento: volta ao mapa e o painel do objeto aberto. */
export function CampHud({ session, onLeave }: Props) {
  const [open, setOpen] = useState<CampStationId | null>(null);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useEffect(() => gameEvents.on('camp-open', setOpen), []);
  useEffect(() => session.subscribe(rerender), [session]);

  // Esc fecha o painel ou, sem painel, volta ao mapa; A também volta ao mapa.
  const keys = useRef({ open, onLeave });
  keys.current = { open, onLeave };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      if (e.key === 'Escape' && keys.current.open) return setOpen(null);
      if (e.key === 'Escape' || e.key.toLowerCase() === 'a') keys.current.onLeave();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const station = campLayout(1, 0).stations.find((s) => s.id === open);
  const Content = open && open !== 'equipamento' ? CONTENT[open] : null;
  return (
    <div className="hud">
      <div className="hud-plate camp-title">
        <div className="hud-title">Acampamento</div>
        <HudButton title="Voltar ao mapa (A ou Esc)" onClick={onLeave}>
          Voltar ao mapa
        </HudButton>
      </div>
      {open === 'equipamento' && <EquipmentScreen session={session} onClose={() => setOpen(null)} />}
      {station && Content && (
        <div className="game-menu-backdrop" onClick={() => setOpen(null)}>
          <div className="hud-plate camp-panel" role="dialog" aria-label={station.label} onClick={(e) => e.stopPropagation()}>
            <div className="hud-title game-menu-title">{station.label}</div>
            <div className="camp-content">
              <Content session={session} />
            </div>
            <HudButton title="Fechar (Esc)" onClick={() => setOpen(null)}>
              Fechar
            </HudButton>
          </div>
        </div>
      )}
    </div>
  );
}
