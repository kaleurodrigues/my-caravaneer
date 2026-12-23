import { formatDate } from '../game/world/calendar';
import { useState } from 'react';
import type { SaveFile, SaveManager } from '../save/saveManager';

interface Props {
  saves: SaveManager;
  onLoad: (saveId: string) => void;
  onClose: () => void;
}

const savedAtFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function playerName(save: SaveFile): string {
  return save.state.player?.name || 'Viajante sem nome';
}

function formatSavedAt(save: SaveFile): string {
  const date = new Date(save.savedAt);
  return isNaN(date.getTime()) ? '?' : savedAtFormat.format(date);
}

/** Lista dos jogos salvos, do mais recente para o mais antigo, para carregar ou apagar. */
export function LoadGamePanel({ saves, onLoad, onClose }: Props) {
  const [list, setList] = useState(() => saves.list());
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);

  const remove = (id: string) => {
    saves.delete(id);
    setConfirmingDelete(null);
    setList(saves.list());
  };

  return (
    <section className="panel load-game" aria-label="Carregar jogo">
      <h2>Carregar jogo</h2>
      {list.length === 0 ? (
        <p className="muted">Nenhum jogo salvo.</p>
      ) : (
        <ul className="save-list">
          {list.map((save) => {
            const name = playerName(save);
            return (
              <li key={save.id} className="save-slot">
                <div className="save-info">
                  <strong>{name}</strong>
                  <span>
                    {formatDate(save.state.day)} · Dinheiro: {Math.floor(save.state.money).toLocaleString("pt-BR")}
                  </span>
                  <span className="muted">Salvo em {formatSavedAt(save)}</span>
                </div>
                {confirmingDelete === save.id ? (
                  <div className="save-actions">
                    <span className="save-confirm">Apagar este jogo?</span>
                    <button className="menu-button small" onClick={() => setConfirmingDelete(null)}>
                      Não
                    </button>
                    <button
                      className="menu-button small danger"
                      onClick={() => remove(save.id)}
                      aria-label={`Confirmar apagar ${name}`}
                    >
                      Apagar
                    </button>
                  </div>
                ) : (
                  <div className="save-actions">
                    <button
                      className="menu-button small"
                      onClick={() => onLoad(save.id)}
                      aria-label={`Carregar ${name}`}
                    >
                      Carregar
                    </button>
                    <button
                      className="menu-button small danger"
                      onClick={() => setConfirmingDelete(save.id)}
                      aria-label={`Apagar ${name}`}
                    >
                      Apagar
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="panel-actions">
        <button className="menu-button" onClick={onClose}>
          Voltar
        </button>
      </div>
    </section>
  );
}
