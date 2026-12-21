import { createNewGameState, type GameState } from '../src/save/saveManager';
import { Fog } from '../src/game/world/fog';
import { findPath, hoursPerTile } from '../src/game/world/pathfinding';
import { WorldSession, cityAt, formatClock, formatDuration } from '../src/game/world/session';
import { Terrain, TERRAINS } from '../src/game/world/terrain';
import {
  CITIES,
  REGIONS,
  ROADS,
  START_CITY,
  UNLOCK_STAGES,
  cityById,
  getWorldMap,
  idx,
  isPassable,
  reachable,
} from '../src/game/world/worldMap';

const map = getWorldMap();

function newSession(persist: (s: GameState) => void = () => {}) {
  return new WorldSession(createNewGameState(), persist);
}

/** Roda a sessão até parar (com limite para não travar o teste). */
function runUntilIdle(session: WorldSession, maxSeconds = 10_000) {
  for (let t = 0; t < maxSeconds && session.activity.kind !== 'idle'; t += 0.5) session.tick(0.5);
}

describe('mapa do mundo', () => {
  it('é sempre igual', () => {
    const a = getWorldMap();
    expect(a).toBe(getWorldMap());
    expect(map.terrain.length).toBe(map.width * map.height);
  });

  it('tem vários tipos de terreno', () => {
    const counts = new Map<number, number>();
    for (const t of map.terrain) counts.set(t, (counts.get(t) ?? 0) + 1);
    for (const t of Object.values(Terrain)) expect(counts.get(t) ?? 0).toBeGreaterThan(0);
  });

  it('cada cidade fica num chão transitável e na região certa', () => {
    const expected: Record<string, number> = {
      'poco-velho': 0, ferrolha: 0, 'vila-sucata': 0, 'salina-branca': 0, mirante: 0, 'passo-do-corvo': 0,
      cisterna: 1, 'sete-pocos': 1, 'duna-torta': 1, refinaria: 1,
      calcario: 2, 'ponte-seca': 2, 'tres-antenas': 2,
      'porto-areia': 3, 'ferro-velho': 3, 'farol-cego': 3,
    };
    for (const c of CITIES) {
      expect(isPassable(map, c.x, c.y), c.id).toBe(true);
      expect(map.region[idx(c.x, c.y)], c.id).toBe(expected[c.id]);
    }
  });

  it('a cidade que libera cada região fica numa região que já pode estar aberta', () => {
    for (const r of REGIONS) {
      if (!r.unlockedBy) continue;
      const city = cityById(r.unlockedBy)!;
      expect(map.region[idx(city.x, city.y)]).not.toBe(r.id);
    }
  });

  it('todas as cidades são alcançáveis em cada etapa de desbloqueio', () => {
    const start = cityById(START_CITY)!;
    for (const stage of UNLOCK_STAGES) {
      const allowed = new Set(stage);
      const seen = reachable(map, start.x, start.y, allowed);
      for (const c of CITIES.filter((c) => allowed.has(map.region[idx(c.x, c.y)]))) {
        expect(seen[idx(c.x, c.y)], `${c.id} na etapa ${stage}`).toBe(1);
      }
    }
  });

  it('estradas só ligam lugares muito próximos', () => {
    for (const [a, b] of ROADS) {
      const ca = cityById(a)!;
      const cb = cityById(b)!;
      expect(Math.hypot(ca.x - cb.x, ca.y - cb.y)).toBeLessThan(15);
      expect(map.road[idx(ca.x, ca.y)]).toBe(1);
    }
  });
});

describe('caminho', () => {
  it('dunas são mais lentas que salina e estrada é a mais rápida', () => {
    expect(TERRAINS[Terrain.Dunas].speed).toBeLessThan(TERRAINS[Terrain.Areia].speed);
    expect(TERRAINS[Terrain.Salina].speed).toBeGreaterThan(TERRAINS[Terrain.Areia].speed);
    const a = cityById('ferrolha')!;
    // Ferrolha fica na ponta de uma estrada.
    expect(hoursPerTile(map, a.x, a.y)).toBeCloseTo(2 / (4 * 1.5), 9);
  });

  it('não entra em região bloqueada', () => {
    const start = cityById(START_CITY)!;
    const dest = cityById('cisterna')!;
    expect(findPath(map, [start.x, start.y], [dest.x, dest.y], (r) => r === 0)).toBeNull();
    const path = findPath(map, [start.x, start.y], [dest.x, dest.y], (r) => r <= 1);
    expect(path).not.toBeNull();
    for (const [x, y] of path!.tiles) expect([0, 1]).toContain(map.region[idx(x, y)]);
  });

  it('desvia de montanhas', () => {
    const start = cityById(START_CITY)!;
    const dest = cityById('ferrolha')!;
    const path = findPath(map, [start.x, start.y], [dest.x, dest.y], () => true)!;
    for (const [x, y] of path.tiles) expect(isPassable(map, x, y)).toBe(true);
  });
});

describe('névoa', () => {
  it('revela um círculo e volta igual do save', () => {
    const fog = new Fog(map.width, map.height);
    expect(fog.isExplored(10, 10)).toBe(false);
    expect(fog.reveal(10, 10, 3)).toBeGreaterThan(20);
    expect(fog.isExplored(10, 10)).toBe(true);
    expect(fog.isExplored(10, 14)).toBe(false);
    const back = Fog.decode(map.width, map.height, fog.encode());
    expect(Array.from(back.bits)).toEqual(Array.from(fog.bits));
  });

  it('save corrompido começa coberto', () => {
    expect(Fog.decode(map.width, map.height, '%%%').isExplored(0, 0)).toBe(false);
  });
});

describe('sessão do mapa', () => {
  it('começa em Poço Velho, de manhã, com só a primeira região aberta', () => {
    const s = newSession();
    const start = cityById(START_CITY)!;
    expect([s.tileX, s.tileY]).toEqual([start.x, start.y]);
    expect(s.world.hour).toBe(8);
    expect(s.world.unlockedRegions).toEqual([0]);
    expect(s.fog.isExplored(start.x, start.y)).toBe(true);
  });

  it('o tempo não passa com a caravana parada', () => {
    const s = newSession();
    s.tick(100);
    expect(s.world.hour).toBe(8);
    expect(s.state.day).toBe(1);
  });

  it('viaja até outra cidade, passando o tempo e revelando o caminho', () => {
    const saved: GameState[] = [];
    const s = newSession((st) => saved.push(structuredClone(st)));
    const dest = cityById('ferrolha')!;
    const result = s.travelTo(dest.x, dest.y);
    expect(result.ok).toBe(true);
    const hours = result.ok ? result.hours : 0;
    runUntilIdle(s);
    expect([s.tileX, s.tileY]).toEqual([dest.x, dest.y]);
    expect(s.state.location).toBe('ferrolha');
    const elapsed = (s.state.day - 1) * 24 + s.world.hour - 8;
    expect(elapsed).toBeCloseTo(hours, 5);
    expect(s.fog.isExplored(dest.x, dest.y)).toBe(true);
    expect(saved.at(-1)?.world?.visitedCities).toContain('ferrolha');
  });

  it('chegar à cidade da fronteira libera a região seguinte', () => {
    const s = newSession();
    const messages: string[] = [];
    s.onMessage((m) => messages.push(m));
    const mirante = cityById('mirante')!;
    s.travelTo(mirante.x, mirante.y);
    runUntilIdle(s);
    expect(s.world.unlockedRegions).toContain(1);
    expect(messages.some((m) => m.includes('Mar de Dunas'))).toBe(true);
    const cisterna = cityById('cisterna')!;
    expect(s.travelTo(cisterna.x, cisterna.y).ok).toBe(true);
  });

  it('recusa destino bloqueado ou intransitável', () => {
    const s = newSession();
    const cisterna = cityById('cisterna')!;
    expect(s.travelTo(cisterna.x, cisterna.y)).toEqual({ ok: false, reason: 'bloqueada' });
    let mountain = -1;
    for (let i = 0; i < map.terrain.length; i++) {
      if (map.terrain[i] === Terrain.Montanha && map.region[i] === 0 && !map.road[i]) {
        mountain = i;
        break;
      }
    }
    expect(s.travelTo(mountain % map.width, Math.floor(mountain / map.width))).toEqual({
      ok: false,
      reason: 'intransitavel',
    });
  });

  it('parar no meio do caminho deixa a caravana no deserto', () => {
    const s = newSession();
    const dest = cityById('mirante')!;
    s.travelTo(dest.x, dest.y);
    s.tick(2);
    s.stop();
    expect(s.activity.kind).toBe('idle');
    expect(s.state.location).toBe('deserto');
    const hour = s.world.hour;
    s.tick(5);
    expect(s.world.hour).toBe(hour);
  });

  it('esperar e acampar passam o tempo e viram o dia', () => {
    const s = newSession();
    s.wait(20, 'Acampando');
    runUntilIdle(s);
    expect(s.state.day).toBe(2);
    expect(s.world.hour).toBeCloseTo(4, 5);
  });

  it('continua de onde parou ao carregar o save', () => {
    let last: GameState | null = null;
    const s = newSession((st) => (last = structuredClone(st)));
    const dest = cityById('salina-branca')!;
    s.travelTo(dest.x, dest.y);
    runUntilIdle(s);
    const again = new WorldSession(last!, () => {});
    expect([again.tileX, again.tileY]).toEqual([dest.x, dest.y]);
    expect(again.fog.isExplored(dest.x, dest.y)).toBe(true);
  });

  it('cidade ocupa a casa vizinha e formata tempo', () => {
    const c = cityById('ferrolha')!;
    expect(cityAt(c.x + 1, c.y - 1)?.id).toBe('ferrolha');
    expect(formatDuration(0.5)).toBe('30 min');
    expect(formatDuration(5)).toBe('5 h');
    expect(formatDuration(28)).toBe('1 d 4 h');
    expect(formatClock(13.5)).toBe('13:30');
  });
});

describe('atalhos de desenvolvimento', () => {
  it('teletransporta sem passar tempo e libera a região da cidade de destino', () => {
    const s = newSession();
    const mirante = cityById('mirante')!;
    expect(s.teleport(mirante.x, mirante.y)).toBe(true);
    expect([s.tileX, s.tileY]).toEqual([mirante.x, mirante.y]);
    expect(s.world.hour).toBe(8);
    expect(s.state.location).toBe('mirante');
    expect(s.world.unlockedRegions).toContain(1);
  });

  it('revela o mapa todo e abre todas as regiões', () => {
    const s = newSession();
    s.revealAll();
    expect(s.fog.isExplored(map.width - 1, map.height - 1)).toBe(true);
    expect([...s.world.unlockedRegions].sort()).toEqual([0, 1, 2, 3]);
  });
});
