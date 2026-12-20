interface Props {
  onClose: () => void;
}

export function CreditsPanel({ onClose }: Props) {
  return (
    <section className="panel" aria-label="Créditos">
      <h2>Créditos</h2>
      <p>Um jogo original de caravanas, comércio e sobrevivência.</p>
      <p>Criado por kaleu.</p>
      <p className="muted">Feito com Phaser, React e TypeScript.</p>
      <div className="panel-actions">
        <button className="menu-button" onClick={onClose}>
          Voltar
        </button>
      </div>
    </section>
  );
}
