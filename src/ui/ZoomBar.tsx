import { useEffect, useState } from 'react';
import { gameEvents, type WorldZoom } from '../game/events';
import { HudButton } from './hudParts';

/**
 * Barra de zoom, discreta: um trilho fino com um ponto por nível e um cursor que desliza
 * junto com a animação do zoom. O trecho que não dá para afastar fica apagado.
 * Serve ao mapa-múndi, ao acampamento e às localidades; as teclas + e - fazem o mesmo.
 */
export function ZoomBar() {
  const [zoom, setZoom] = useState<WorldZoom | null>(null);
  useEffect(() => {
    const off = gameEvents.on('world-zoom', setZoom);
    gameEvents.emit('world-zoom-ask');
    return off;
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest('input, select, textarea');
      // Com uma tela aberta por cima, o zoom fica parado.
      if (e.ctrlKey || e.altKey || e.metaKey || typing || document.querySelector('[role=dialog]')) return;
      if (e.key === '+' || e.key === '=') gameEvents.emit('world-zoom-to', { step: 1 });
      if (e.key === '-' || e.key === '_') gameEvents.emit('world-zoom-to', { step: -1 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  if (!zoom) return null;
  // De cima (mais perto) para baixo (mais afastado).
  const top = (t: number) => `${(1 - t) * 100}%`;
  return (
    <div className="hud-zoom" role="group" aria-label="Zoom">
      <HudButton title="Aproximar (+ ou roda do mouse)" onClick={() => gameEvents.emit('world-zoom-to', { step: 1 })}>
        +
      </HudButton>
      <div className="zoom-track">
        <div className="zoom-groove" />
        <div className="zoom-off" style={{ top: top(zoom.minT), bottom: 0 }} />
        {zoom.levels.map((t, i) => (
          <button
            key={i}
            className={`zoom-notch${t < zoom.minT - 1e-6 ? ' off' : ''}${i === zoom.level ? ' on' : ''}`}
            style={{ top: top(t) }}
            title={`Zoom ${i + 1}`}
            aria-label={`Zoom nível ${i + 1}`}
            disabled={t < zoom.minT - 1e-6}
            onClick={() => gameEvents.emit('world-zoom-to', { level: i })}
          />
        ))}
        <div className="zoom-knob" style={{ top: top(zoom.t) }} />
      </div>
      <HudButton title="Afastar (- ou roda do mouse)" onClick={() => gameEvents.emit('world-zoom-to', { step: -1 })}>
        −
      </HudButton>
    </div>
  );
}
