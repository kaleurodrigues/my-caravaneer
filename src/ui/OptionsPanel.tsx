import { useState } from 'react';
import { loadSettings, saveSettings, type Settings } from '../save/settings';

interface Props {
  onClose: () => void;
}

export function OptionsPanel({ onClose }: Props) {
  const [settings, setSettings] = useState<Settings>(() => loadSettings(window.localStorage));

  const update = (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveSettings(window.localStorage, next);
  };

  const toggleFullscreen = (on: boolean) => {
    update({ fullscreen: on });
    if (on && !document.fullscreenElement) void document.documentElement.requestFullscreen?.();
    if (!on && document.fullscreenElement) void document.exitFullscreen?.();
  };

  return (
    <section className="panel" aria-label="Opções">
      <h2>Opções</h2>
      <label className="option-row">
        <span>Música</span>
        <input
          type="range"
          min={0}
          max={100}
          value={settings.musicVolume}
          onChange={(e) => update({ musicVolume: Number(e.target.value) })}
        />
        <span className="option-value">{settings.musicVolume}</span>
      </label>
      <label className="option-row">
        <span>Efeitos</span>
        <input
          type="range"
          min={0}
          max={100}
          value={settings.sfxVolume}
          onChange={(e) => update({ sfxVolume: Number(e.target.value) })}
        />
        <span className="option-value">{settings.sfxVolume}</span>
      </label>
      <label className="option-row">
        <span>Tela cheia</span>
        <input
          type="checkbox"
          checked={settings.fullscreen}
          onChange={(e) => toggleFullscreen(e.target.checked)}
        />
      </label>
      <div className="panel-actions">
        <button className="menu-button" onClick={onClose}>
          Voltar
        </button>
      </div>
    </section>
  );
}
