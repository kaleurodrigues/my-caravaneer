import { ATTRIBUTES } from '../game/characters/attributes';
import { levelOf } from '../game/characters/progress';
import { SKILLS, carryLimit, skillOf } from '../game/characters/stats';
import { MAX_MEMBERS } from '../game/camp/limits';
import { equipmentWeight } from '../game/items/items';
import { caravanSpeed } from '../game/items/transports';
import type { Applicant } from '../game/world/hiring';
import type { WorldSession } from '../game/world/session';
import { FACE, Figure, useCharacterSprites } from './Figure';
import { AttributeIcon } from './hudParts';

/** Quantas perícias, das melhores para as piores, cada candidato mostra. */
const SHOWN_SKILLS = 4;

const num = (n: number, digits = 0) => n.toLocaleString('pt-BR', { maximumFractionDigits: digits });

/** Quem procura trabalho na localidade, com o que sabe fazer e quanto pede. */
export function HirePanel({ session }: { session: WorldSession }) {
  const sprites = useCharacterSprites();
  const applicants = session.applicants;
  const slower = (a: Applicant) =>
    caravanSpeed([...session.members, a].map((m) => m.attributes.reflexos), session.transports, session.supplies.fuel > 0) < session.kmh;

  return (
    <div className="hire">
      <div className="hire-facts">
        <span>
          Pessoas <strong>{session.crew} de {MAX_MEMBERS}</strong>
        </span>
        <span>
          Salários <strong>$ {num(session.weeklyWages)} por semana</strong>
        </span>
        <span>
          Dinheiro <strong>$ {num(session.state.money, 2)}</strong>
        </span>
      </div>
      {applicants.length === 0 && <p>Ninguém procura trabalho aqui agora. Chega gente nova com o passar das semanas.</p>}
      <ul className="hire-list">
        {applicants.map((a) => {
          const best = [...SKILLS].sort((x, y) => skillOf(a, y.id) - skillOf(a, x.id)).slice(0, SHOWN_SKILLS);
          const block = session.hireBlock(a);
          return (
            <li key={a.name} className="hire-card">
              <Figure sprites={sprites} member={a} view={FACE} dir="south" className="hire-face" />
              <div className="hire-who">
                <strong>{a.name}</strong>
                <span className="hire-attrs">
                  Nível {levelOf(a)}
                  {ATTRIBUTES.map((t) => (
                    <span key={t.id} title={t.label}>
                      <AttributeIcon id={t.id} />
                      {a.attributes[t.id]}
                    </span>
                  ))}
                </span>
                <span className="hire-skills">{best.map((s) => `${s.label} ${skillOf(a, s.id)}`).join(' · ')}</span>
                <span className="hire-skills">
                  Leva mais {num(carryLimit(a) - equipmentWeight(a.equipment ?? {}))} kg
                  {slower(a) && <em> · Deixa a caravana mais lenta</em>}
                </span>
              </div>
              <div className="hire-deal">
                <span>
                  <strong>$ {num(a.salary)}</strong> por semana
                </span>
                <button className="town-item" disabled={block !== null} title={block ?? `Paga $ ${num(a.salary)} agora, pela primeira semana`} aria-label={`Contratar ${a.name}`} onClick={() => session.hire(a)}>
                  Contratar
                </button>
                {block && <small className="hire-block">{block}</small>}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="hire-note">A primeira semana é paga na hora. Cada pessoa come e bebe da carga, e vem só com a roupa do corpo.</p>
    </div>
  );
}
