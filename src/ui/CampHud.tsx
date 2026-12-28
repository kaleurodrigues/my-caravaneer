import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { campLayout, type CampStationId } from '../game/camp/layout';
import { MAX_MEMBERS, MAX_TRANSPORTS, tentsFor } from '../game/camp/limits';
import { ATTRIBUTES } from '../game/characters/attributes';
import { CARAVAN_SKILLS, caravanSkill, visionFactor } from '../game/characters/caravanSkills';
import { levelOf } from '../game/characters/progress';
import { SKILLS, statusOf } from '../game/characters/stats';
import { gameEvents } from '../game/events';
import type { WorldSession } from '../game/world/session';
import { TRANSPORTS, TRANSPORT_IDS, countKind, transportCount, transportUse, transportsLoad } from '../game/items/transports';
import { CargoScreen } from './CargoScreen';
import { EquipmentScreen } from './EquipmentScreen';
import { AttributeName, HudButton, SkillAttributes } from './hudParts';
import { ZoomBar } from './ZoomBar';

interface Props {
  session: WorldSession;
  /** Texto do botão de saída. */
  back?: string;
  /** Volta ao mapa-múndi ou à cidade. */
  onLeave: () => void;
}

const Pending = ({ children }: { children: ReactNode }) => <p className="camp-pending">{children}</p>;

const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

/** Perícias da caravana inteira, com o efeito das que já funcionam. */
function CaravanSkills({ session }: { session: WorldSession }) {
  const { food, hay } = session.gathered;
  const effect: Partial<Record<string, string>> = {
    visao: `+${num((visionFactor(session.members) - 1) * 100)}% de visão`,
    caca: `${num(food)} kg de comida por dia`,
    coleta: countKind(session.transports, 'animal') + countKind(session.transports, 'herd') > 0 ? `${num(hay)} kg de feno por dia` : 'Traz feno quando houver animais',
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
      {session.hired.length > 0 && (
        <>
          <div className="camp-row">
            <span>Salários por semana</span>
            <span className="num">$ {num(session.weeklyWages)}</span>
          </div>
          <div className="camp-row camp-head">
            <span>Contratados</span>
          </div>
          {session.hired.map((m, i) => (
            <div className="camp-row" key={`${i}-${m.name}`} title={`Saúde ${Math.round(statusOf(m, 'saude').now)} de ${statusOf(m, 'saude').max}`}>
              <span>
                {m.name}
                <small className="skill-effect">
                  Nível {levelOf(m)} · Moral {Math.round(statusOf(m, 'moral').now)}
                </small>
              </span>
              <span className="num">$ {num(m.salary)}</span>
            </div>
          ))}
        </>
      )}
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

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="camp-row">
    <span>{label}</span>
    <span className="num">{children}</span>
  </div>
);

function Transports({ session }: { session: WorldSession }) {
  const own = session.transports;
  const fuel = transportUse(own, 'fuel');
  const hay = transportUse(own, 'hay');
  const fuelled = session.supplies.fuel > 0;
  return (
    <>
      <Row label="Transportes">
        {transportCount(own)} de {MAX_TRANSPORTS}
      </Row>
      {transportCount(own) === 0 ? (
        <Pending>A caravana ainda não tem transportes: só os membros carregam as coisas.</Pending>
      ) : (
        <>
          {TRANSPORT_IDS.filter((id) => own[id]).map((id) => (
            <Row key={id} label={TRANSPORTS[id].plural}>
              {own[id]}
            </Row>
          ))}
          <div className="camp-row camp-head">
            <span>Todos juntos</span>
          </div>
          <Row label="Carregam até">{num(transportsLoad(own, fuelled))} kg</Row>
          {hay > 0 && <Row label="Feno por dia">{num(hay)} kg</Row>}
          {hay > 0 && <Row label="Água por dia">{num(transportUse(own, 'water'))} L</Row>}
          {fuel > 0 && <Row label="Combustível em 100 km">{num(fuel)} L</Row>}
          {fuel > 0 && !fuelled && <Pending>Sem combustível, os veículos não ajudam a carregar.</Pending>}
        </>
      )}
    </>
  );
}

/** Painéis pequenos; o equipamento e a carga têm telas inteiras. */
const CONTENT: Record<Exclude<CampStationId, 'equipamento' | 'cargas'>, (p: { session: WorldSession }) => ReactNode> = {
  membros: Members,
  transportes: Transports,
  oficina: () => <Pending>A fabricação de itens ainda vai ser feita.</Pending>,
  gerenciamento: () => <Pending>O gerenciamento ainda vai ser definido.</Pending>,
};

/** Interface do acampamento: volta ao mapa e o painel do objeto aberto. */
export function CampHud({ session, back = 'Voltar ao mapa', onLeave }: Props) {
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

  const station = campLayout(1, {}).stations.find((s) => s.id === open);
  const Content = open && open !== 'equipamento' && open !== 'cargas' ? CONTENT[open] : null;
  return (
    <div className="hud">
      <ZoomBar />
      <div className="hud-plate camp-title">
        <div className="hud-title">Acampamento</div>
        <HudButton title={`${back} (A ou Esc)`} onClick={onLeave}>
          {back}
        </HudButton>
      </div>
      {open === 'equipamento' && <EquipmentScreen session={session} onClose={() => setOpen(null)} />}
      {open === 'cargas' && <CargoScreen session={session} onClose={() => setOpen(null)} />}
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
