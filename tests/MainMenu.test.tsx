import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SaveManager, createNewGameState } from '../src/save/saveManager';
import { MainMenu } from '../src/ui/MainMenu';
import { memoryStorage } from './memoryStorage';

afterEach(cleanup);

describe('MainMenu', () => {
  it('desativa Continuar quando não há save', () => {
    render(<MainMenu saves={new SaveManager(memoryStorage())} onStart={() => {}} />);
    expect(screen.getByRole('button', { name: 'Continuar' })).toHaveProperty('disabled', true);
  });

  it('Novo jogo abre a criação de personagem e salva a aparência', () => {
    const saves = new SaveManager(memoryStorage());
    const onStart = vi.fn();
    render(<MainMenu saves={saves} onStart={onStart} />);
    fireEvent.click(screen.getByRole('button', { name: 'Novo jogo' }));
    expect(saves.hasSave()).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Feminino' }));
    const start = screen.getByRole('button', { name: 'Começar jornada' });
    expect(start).toHaveProperty('disabled', true); // ainda há pontos para distribuir
    fireEvent.click(screen.getByRole('button', { name: 'Atributos aleatórios' }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: '  Samira  ' } });
    fireEvent.click(start);
    const player = saves.load()?.state.player;
    expect(player?.appearance.body).toBe('feminino');
    expect(player?.name).toBe('Samira');
    expect(Object.values(player!.attributes).reduce((a, b) => a + b, 0)).toBe(20);
    expect(onStart).toHaveBeenCalledOnce();
  });

  it('pede confirmação antes de sobrescrever um save', () => {
    const saves = new SaveManager(memoryStorage());
    saves.save({ ...createNewGameState(), day: 42 });
    const onStart = vi.fn();
    render(<MainMenu saves={saves} onStart={onStart} />);

    fireEvent.click(screen.getByRole('button', { name: 'Novo jogo' }));
    expect(onStart).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(saves.load()?.state.day).toBe(42);

    fireEvent.click(screen.getByRole('button', { name: 'Novo jogo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Começar novo jogo' }));
    expect(saves.load()?.state.day).toBe(42);
    fireEvent.click(screen.getByRole('button', { name: 'Personagem aleatório' }));
    fireEvent.click(screen.getByRole('button', { name: 'Começar jornada' }));
    expect(saves.load()?.state.day).toBe(1);
    expect(onStart).toHaveBeenCalledOnce();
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
