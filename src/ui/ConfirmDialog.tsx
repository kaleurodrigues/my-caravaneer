interface Props {
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ message, confirmLabel, onConfirm, onCancel }: Props) {
  return (
    <div className="panel" role="dialog" aria-modal="true">
      <p>{message}</p>
      <div className="panel-actions">
        <button className="menu-button" onClick={onCancel}>
          Cancelar
        </button>
        <button className="menu-button danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}
