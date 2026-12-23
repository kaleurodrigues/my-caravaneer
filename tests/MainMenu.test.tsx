import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SaveManager, createNewGameState } from '../src/save/saveManager';
import { MainMenu } from '../src/ui/MainMenu';
import { memoryStorage } from './memoryStorage';

afterEach(cleanup);

function withPlayer(name: string, day: number) {
  const state = createNewGameState();
  return { ...state, day, player: { name } as never };
}

describe('MainMenu', () => {
  it('desativa Carregar jogo quando não há saves', () => {
    render(<MainMenu saves={new SaveManager(memoryStorage())} onStart={() => {}} />);
    expect(screen.getByRole('button', { name: 'Carregar jogo' })).toHaveProperty('disabled', true);
    expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull();
  });

  it('Novo jogo abre a criação de personagem e cria um save', () => {
    const saves = new SaveManager(memoryStorage());
    const onStart = vi.fn();
    render(<MainMenu saves={saves} onStart={onStart} />);
    fireEvent.click(screen.getByRole('button', { name: 'Novo jogo' }));
    expect(saves.hasSaves()).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Feminino' }));
    const start = screen.getByRole('button', { name: 'Começar jornada' });
    expect(start).toHaveProperty('disabled', true); // ainda há pontos para distribuir
    fireEvent.click(screen.getByRole('button', { name: 'Atributos aleatórios' }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: '  Samira  ' } });
    fireEvent.change(screen.getByLabelText('Especialidade'), { target: { value: 'rifles' } });
    expect(start).toHaveProperty('disabled', true); // a especialidade exige uma desvantagem
    fireEvent.change(screen.getByLabelText('Desvantagem'), { target: { value: 'sedento' } });
    fireEvent.click(start);
    const [save] = saves.list();
    const player = save.state.player;
    expect(player?.appearance.body).toBe('feminino');
    expect(player?.name).toBe('Samira');
    expect([player?.specialty, player?.drawback]).toEqual(['rifles', 'sedento']);
    expect(Object.values(player!.attributes).reduce((a, b) => a + b, 0)).toBe(20);
    expect(onStart).toHaveBeenCalledExactlyOnceWith(save.id);
  });

  it('Novo jogo não apaga os saves existentes', () => {
    const saves = new SaveManager(memoryStorage());
    const old = saves.create({ ...createNewGameState(), day: 42 });
    render(<MainMenu saves={saves} onStart={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Novo jogo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Personagem aleatório' }));
    fireEvent.click(screen.getByRole('button', { name: 'Começar jornada' }));
    expect(saves.list()).toHaveLength(2);
    expect(saves.load(old.id)?.state.day).toBe(42);
  });

  it('Carregar jogo lista os saves e entra no escolhido', () => {
    const saves = new SaveManager(memoryStorage());
    saves.create(withPlayer('Samira', 3), new Date('2026-01-01T00:00:00Z'));
    const omar = saves.create(withPlayer('Omar', 12), new Date('2026-02-01T00:00:00Z'));
    const onStart = vi.fn();
    render(<MainMenu saves={saves} onStart={onStart} />);

    fireEvent.click(screen.getByRole('button', { name: 'Carregar jogo' }));
    const panel = screen.getByRole('region', { name: 'Carregar jogo' });
    expect(panel.textContent).toContain('12-JUL-80');
    expect(screen.getAllByRole('button', { name: /^Carregar / }).map((b) => b.getAttribute('aria-label'))).toEqual([
      'Carregar Omar',
      'Carregar Samira',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Carregar Omar' }));
    expect(onStart).toHaveBeenCalledExactlyOnceWith(omar.id);
  });

  it('apaga um save só depois de confirmar', () => {
    const saves = new SaveManager(memoryStorage());
    saves.create(withPlayer('Samira', 3));
    saves.create(withPlayer('Omar', 12));
    render(<MainMenu saves={saves} onStart={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Carregar jogo' }));

    fireEvent.click(screen.getByRole('button', { name: 'Apagar Samira' }));
    fireEvent.click(screen.getByRole('button', { name: 'Não' }));
    expect(saves.list()).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Apagar Samira' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar apagar Samira' }));
    expect(saves.list().map((s) => s.state.player?.name)).toEqual(['Omar']);
    expect(screen.queryByRole('button', { name: 'Carregar Samira' })).toBeNull();
  });

  it('abre e fecha Opções e Créditos', () => {
    render(<MainMenu saves={new SaveManager(memoryStorage())} onStart={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Opções' }));
    expect(screen.getByRole('region', { name: 'Opções' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Créditos' }));
    expect(screen.getByRole('region', { name: 'Créditos' })).toBeTruthy();
  });
});
