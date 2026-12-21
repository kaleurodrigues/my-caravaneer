import { createNewGameState, type GameState } from '../src/save/saveManager';
import { Fog } from '../src/game/world/fog';
import { findPath } from '../src/game/world/pathfinding';
import { WorldSession, cityAt, formatClock, formatDuration } from '../src/game/world/session';
import { BASE_KMH, HOURS_PER_TILE, TILE_KM } from '../src/game/world/terrain';
import {
  REGIONS,
  SETTLEMENT_TYPES,
  START_ID,
  WORLD_VERSION,
  getWorldMap,
  idx,
  reachable,
  FACTIONS,
  FACTION_TYPES,
  settlementById,
  type Settlement,
} from '../src/game/world/worldMap';

const map = getWorldMap();
const start = settlementById(START_ID)!;

function newSession(persist: (s: GameState) => void = () => {}) {
  return new WorldSession(createNewGameState(), persist);
}

/** Roda a sessão até parar (com limite para não travar o teste). */
function runUntilIdle(session: WorldSession, maxSeconds = 100_000) {
  for (let t = 0; t < maxSeconds && session.activity.kind !== 'idle'; t += 1) session.tick(1);
}

/** Localidade comum mais perto do início, na primeira região. */
function nearestInStart(): Settlement {
  return map.settlements
    .filter((s) => s.region === 0 && s.id !== START_ID)
    .sort((a, b) => Math.hypot(a.x - start.x, a.y - start.y) - Math.hypot(b.x - start.x, b.y - start.y))[0];
}

/** Uma localidade de outra facção, longe do início. */
const far = (region: number) => map.settlements.find((s) => s.region === region)!;

describe('mapa do mundo', () => {
  it('é sempre igual', () => {
    expect(getWorldMap()).toBe(map);
    expect(map.region.length).toBe(map.width * map.height);
  });

  it('leva uns 3 meses para atravessar de oeste a leste', () => {
    // 16 h de marcha por dia, sempre na mesma velocidade.
    const km = map.width * TILE_KM;
    const days = km / BASE_KMH / 16;
    expect(days).toBeGreaterThan(80);
    expect(days).toBeLessThan(100);
  });

  it('tem todos os tipos de localidade, com nomes e ids únicos', () => {
    const types = new Set(map.settlements.map((s) => s.type));
    for (const t of SETTLEMENT_TYPES) expect(types.has(t)).toBe(true);
    expect(new Set(map.settlements.map((s) => s.id)).size).toBe(map.settlements.length);
    expect(new Set(map.settlements.map((s) => s.name)).size).toBe(map.settlements.length);
    expect(map.settlements.length).toBe(FACTIONS.length * FACTION_TYPES.length);
  });

  it('são cinco facções, com os Xerifes no centro', () => {
    expect(REGIONS.map((r) => r.faction).sort()).toEqual([...FACTIONS].sort());
    const xerifes = REGIONS.find((r) => r.faction === 'xerifes')!;
    expect(map.region[idx(map.width / 2, map.height / 2)]).toBe(xerifes.id);
    expect(start.faction).toBe('nomades');
  });

  it('cada facção tem o mesmo número de cada tipo de localidade, no próprio território', () => {
    const count = (list: Settlement[]) =>
      Object.fromEntries(SETTLEMENT_TYPES.map((t) => [t, list.filter((s) => s.type === t).length]));
    const expected = count(FACTION_TYPES.map((type) => ({ type }) as Settlement));
    for (const r of REGIONS) {
      const own = map.settlements.filter((s) => s.region === r.id);
      expect(count(own), r.name).toEqual(expected);
      for (const s of own) expect(s.faction).toBe(r.faction);
    }
  });

  it('todas as localidades são alcançáveis desde o início', () => {
    const seen = reachable(map, start.x, start.y, new Set(REGIONS.map((r) => r.id)));
    for (const s of map.settlements) expect(seen[idx(s.x, s.y)], s.name).toBe(1);
  });
});

describe('caminho', () => {
  it('vai em linha reta e o tempo só depende da distância', () => {
    const path = findPath(map, [100, 100], [110, 100], () => true)!;
    expect(path.tiles).toHaveLength(11);
    expect(path.hours).toBeCloseTo(10 * HOURS_PER_TILE, 9);
    const diagonal = findPath(map, [100, 100], [105, 105], () => true)!;
    expect(diagonal.hours).toBeCloseTo(5 * Math.SQRT2 * HOURS_PER_TILE, 9);
  });

});

describe('névoa', () => {
  it('revela um círculo e volta igual do save, em texto pequeno', () => {
    const fog = new Fog(map.width, map.height);
    expect(fog.isExplored(10, 10)).toBe(false);
    expect(fog.reveal(10, 10, 3)).toBeGreaterThan(20);
    fog.reveal(500, 400, 30);
    expect(fog.isExplored(10, 10)).toBe(true);
    expect(fog.isExplored(10, 14)).toBe(false);
    const text = fog.encode();
    expect(text.length).toBeLessThan(2000);
    const back = Fog.decode(map.width, map.height, text);
    expect(Array.from(back.bits)).toEqual(Array.from(fog.bits));
  });

  it('save corrompido começa coberto', () => {
    expect(Fog.decode(map.width, map.height, '%%%').isExplored(0, 0)).toBe(false);
  });
});

describe('sessão do mapa', () => {
  it('começa em Poço Velho, de manhã', () => {
    const s = newSession();
    expect([s.tileX, s.tileY]).toEqual([start.x, start.y]);
    expect(s.world.hour).toBe(8);
    expect(s.fog.isExplored(start.x, start.y)).toBe(true);
    expect(s.world.version).toBe(WORLD_VERSION);
  });

  it('recomeça a parte do mundo de um save de outra versão do mapa', () => {
    const state = createNewGameState();
    state.world = { ...newSession().world, version: 1, x: 3, y: 3 };
    const s = new WorldSession(state, () => {});
    expect([s.tileX, s.tileY]).toEqual([start.x, start.y]);
  });

  it('o tempo não passa com a caravana parada', () => {
    const s = newSession();
    s.tick(100);
    expect(s.world.hour).toBe(8);
    expect(s.state.day).toBe(1);
  });

  it('viaja até outra localidade, passando o tempo e revelando o caminho', () => {
    const saved: GameState[] = [];
    const s = newSession((st) => saved.push(structuredClone(st)));
    const dest = nearestInStart();
    const result = s.travelTo(dest.x, dest.y);
    expect(result.ok).toBe(true);
    const hours = result.ok ? result.hours : 0;
    runUntilIdle(s);
    expect([s.tileX, s.tileY]).toEqual([dest.x, dest.y]);
    expect(s.state.location).toBe(dest.id);
    const elapsed = (s.state.day - 1) * 24 + s.world.hour - 8;
    expect(elapsed).toBeCloseTo(hours, 5);
    expect(s.fog.isExplored(dest.x, dest.y)).toBe(true);
    expect(saved.at(-1)?.world?.visitedCities).toContain(dest.id);
  });

  it('a velocidade do tempo acelera relógio e caravana juntos', () => {
    const dest = nearestInStart();
    const normal = newSession();
    normal.travelTo(dest.x, dest.y);
    normal.tick(1);
    const fast = newSession();
    fast.setSpeed(4);
    fast.travelTo(dest.x, dest.y);
    fast.tick(1);
    expect(fast.world.hour - 8).toBeCloseTo((normal.world.hour - 8) * 4, 6);
    expect(Math.hypot(fast.world.x - dest.x, fast.world.y - dest.y)).toBeLessThan(
      Math.hypot(normal.world.x - dest.x, normal.world.y - dest.y),
    );
  });

  it('pausa congela o tempo, e escolher velocidade tira da pausa', () => {
    const dest = nearestInStart();
    const s = newSession();
    s.travelTo(dest.x, dest.y);
    s.setPaused(true);
    s.tick(5);
    expect(s.world.hour).toBe(8);
    expect([s.world.x, s.world.y]).toEqual([s.tileX, s.tileY]);
    s.setSpeed(2);
    expect(s.paused).toBe(false);
    s.tick(1);
    expect(s.world.hour).toBeGreaterThan(8);
  });

  it('a velocidade do tempo fica no save e só aceita 1x a 4x', () => {
    const saved: GameState[] = [];
    const s = newSession((st) => saved.push(structuredClone(st)));
    expect(s.speed).toBe(1);
    s.setSpeed(3);
    expect(s.speed).toBe(3);
    s.save();
    expect(saved.at(-1)?.world?.speed).toBe(3);
    s.setSpeed(9);
    expect(s.speed).toBe(1);
  });

  it('pode ir para o território de qualquer facção desde o começo', () => {
    const s = newSession();
    for (const r of REGIONS.slice(1)) expect(s.travelTo(far(r.id).x, far(r.id).y).ok, r.name).toBe(true);
    expect(s.travelTo(-1, 5)).toEqual({ ok: false, reason: 'intransitavel' });
  });

  it('parar no meio do caminho deixa a caravana no deserto', () => {
    const s = newSession();
    const dest = far(1);
    s.travelTo(dest.x, dest.y);
    s.tick(6);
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
    const dest = nearestInStart();
    s.travelTo(dest.x, dest.y);
    runUntilIdle(s);
    const again = new WorldSession(last!, () => {});
    expect([again.tileX, again.tileY]).toEqual([dest.x, dest.y]);
    expect(again.fog.isExplored(dest.x, dest.y)).toBe(true);
  });

  it('o tipo de uma localidade muda no save sem mexer no mapa', () => {
    let last: GameState | null = null;
    const s = newSession((st) => (last = structuredClone(st)));
    const village = map.settlements.find((p) => p.type === 'vilarejo-pequeno')!;
    s.setSettlementType(village.id, 'vilarejo-medio');
    expect(s.settlementType(village)).toBe('vilarejo-medio');
    expect(village.type).toBe('vilarejo-pequeno');
    expect(new WorldSession(last!, () => {}).settlementType(village)).toBe('vilarejo-medio');
    s.setSettlementType(village.id, 'vilarejo-pequeno');
    expect(s.world.settlementTypes[village.id]).toBeUndefined();
  });

  it('localidade ocupa a casa vizinha e formata tempo', () => {
    expect(cityAt(start.x + 1, start.y - 1)?.id).toBe(START_ID);
    expect(formatDuration(0.5)).toBe('30 min');
    expect(formatDuration(5)).toBe('5 h');
    expect(formatDuration(28)).toBe('1 d 4 h');
    expect(formatClock(13.5)).toBe('13:30');
  });
});

describe('atalhos de desenvolvimento', () => {
  it('teletransporta sem passar tempo', () => {
    const s = newSession();
    const fort = far(2);
    expect(s.teleport(fort.x, fort.y)).toBe(true);
    expect([s.tileX, s.tileY]).toEqual([fort.x, fort.y]);
    expect(s.world.hour).toBe(8);
    expect(s.state.location).toBe(fort.id);
  });

  it('revela o mapa todo', () => {
    const s = newSession();
    s.revealAll();
    expect(s.fog.isExplored(map.width - 1, map.height - 1)).toBe(true);
  });

  it('revelar o mapa pelo painel de desenvolvimento não vai para o save', () => {
    let saved: GameState | null = null;
    const s = newSession((st) => (saved = structuredClone(st)));
    s.save();
    const before = saved!.world!.explored;
    s.revealAll();
    s.save();
    expect(saved!.world!.explored).toBe(before);
  });
});
