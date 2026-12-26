import { useEffect, useReducer, useRef, useState } from 'react';
import { TURN_AP, type BattleField } from '../game/battle/field';
import { sharedCharacterSprites, type CharacterSprites } from '../game/characters/sprites';
import { itemById } from '../game/items/items';
import { HudButton } from './hudParts';
import { ZoomBar } from './ZoomBar';

/** Painel do campo de batalha de teste (menu Dev): qual boneco, que arma, a velocidade e a direção. */
export function BattleHud({ field, onLeave }: { field: BattleField; onLeave: () => void }) {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [sprites, setSprites] = useState<CharacterSprites | null>(null);
  useEffect(() => field.subscribe(rerender), [field]);
  useEffect(() => {
    let on = true;
    sharedCharacterSprites().then((s) => on && setSprites(s), () => {});
    return () => {
      on = false;
    };
  }, []);

  const leave = useRef(onLeave);
  leave.current = onLeave;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || (e.target instanceof HTMLElement && e.target.closest('input, select'))) return;
      const k = e.key.toLowerCase();
      // Esc sai da mira primeiro e, sem mira, do campo.
      if (k === 'escape') return field.aiming ? field.setAiming(false) : leave.current();
      if (k === 'f') field.setAiming(!field.aiming);
      if (k === 'q') field.face(-1);
      if (k === 'e') field.face(1);
      if (k === 'enter' && !(e.target instanceof HTMLElement && e.target.closest('button'))) field.endTurn();
      const unit = Number(k) - 1;
      if (Number.isInteger(unit)) field.select(unit);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [field]);

  const { unit } = field;
  const weapons = sprites ? Object.keys(sprites.hands(unit.look.body)) : [];
  const frozen = sprites?.stance(unit.look.body, 'parado', unit.hands).frozen;
  return (
    <div className="hud">
      <ZoomBar />
      <div className="hud-plate camp-title">
        <div className="hud-title">Campo de batalha (teste)</div>
        <HudButton title="Voltar ao mapa (Esc)" onClick={onLeave}>
          Voltar ao mapa
        </HudButton>
      </div>
      <div className="battle-test" role="group" aria-label="Teste de movimento">
        <strong>Turno {field.turn}</strong>
        <div aria-label={`AP: ${unit.ap} de ${TURN_AP}`}>
          {field.freeAp ? 'AP livre' : `${unit.ap} de ${TURN_AP} AP`}
          <div className="battle-ap" aria-hidden>
            {Array.from({ length: TURN_AP }, (_, i) => (
              <i key={i} className={field.freeAp || i < unit.ap ? 'on' : undefined} />
            ))}
          </div>
        </div>
        <button className="menu-button small" title="Todos recuperam os AP (Enter)" disabled={field.busy} onClick={() => field.endTurn()}>
          Encerrar turno
        </button>
        <button className={`menu-button small${field.aiming ? ' on' : ''}`} title="Escolher o alvo (F)" aria-pressed={field.aiming} disabled={!field.canShoot && !field.aiming} onClick={() => field.setAiming(!field.aiming)}>
          {field.aiming ? 'Escolha o alvo' : field.shooting ? `Atirar (${field.shooting.ap} AP)` : 'Sem arma de tiro'}
        </button>
        <label>
          Boneco
          <select value={field.selected} onChange={(e) => field.select(Number(e.target.value))}>
            {field.units.map((u, i) => (
              <option key={u.name} value={i}>
                {i + 1}. {u.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Arma
          <select value={unit.hands ?? ''} onChange={(e) => field.setHands(e.target.value || null)}>
            <option value="">Nenhuma</option>
            {weapons.map((id) => (
              <option key={id} value={id}>
                {itemById(id)?.name ?? id}
              </option>
            ))}
          </select>
        </label>
        {!weapons.length && sprites && <small>Este corpo ainda não tem armas animadas.</small>}
        {frozen && <small>Esta arma ainda não tem o parado: fica no primeiro quadro do andar.</small>}
        <label>
          Velocidade: {field.speed.toLocaleString('pt-BR')}x
          <input type="range" min={0.25} max={3} step={0.25} value={field.speed} onChange={(e) => field.setSpeed(Number(e.target.value))} />
        </label>
        <div className="battle-turn">
          <button className="menu-button small" title="Virar no sentido anti-horário (Q)" onClick={() => field.face(-1)}>
            ⟲ Q
          </button>
          <button className="menu-button small" title="Virar no sentido horário (E)" onClick={() => field.face(1)}>
            E ⟳
          </button>
        </div>
        <label className="battle-check">
          <input type="checkbox" checked={field.grid} onChange={(e) => field.setGrid(e.target.checked)} /> Mostrar as casas
        </label>
        <label className="battle-check">
          <input type="checkbox" checked={field.freeAp} onChange={(e) => field.setFreeAp(e.target.checked)} /> Andar sem gastar AP
        </label>
        <label className="battle-check">
          <input type="checkbox" checked={field.diagonals} onChange={(e) => field.setDiagonals(e.target.checked)} /> Permitir diagonal (8 direções)
        </label>
        <small>Clique num boneco para escolher e no chão para andar. Para atirar, use o botão ou a tecla F e clique no alvo. Arraste para mover o mapa. Teclas 1 a {field.units.length} trocam de boneco.</small>
      </div>
    </div>
  );
}
