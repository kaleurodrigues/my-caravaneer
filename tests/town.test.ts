import { existsSync, readFileSync } from 'node:fs';
import { CAMP_ART } from '../src/game/camp/layout';
import { TOWN_ART, TOWN_SIZE, townLayout } from '../src/game/town/layout';
import type { SettlementType } from '../src/game/world/worldMap';

const TYPES = Object.keys(TOWN_SIZE) as SettlementType[];
const place = { x: 120, y: 340, faction: 'xerifes' as const };

describe('cenário das localidades', () => {
  it('todas as artes existem, com sombra, e o cenário só usa artes carregadas', () => {
    for (const art of TOWN_ART) for (const s of ['', '-sombra']) expect(existsSync(`public/sprites/cidades/${art}${s}.png`), art + s).toBe(true);
    for (const type of TYPES) {
      const l = townLayout(place, type);
      for (const o of [...l.decor, ...l.places.flatMap((p) => p.objects)]) expect([...TOWN_ART, ...CAMP_ART]).toContain(o.art);
    }
  });

  it('as casas são bem mais altas que uma pessoa', () => {
    const manifest = JSON.parse(readFileSync('public/sprites/cidades/manifest.json', 'utf8'));
    // y é a altura do desenho acima do meio do chão; a pessoa tem uns 60 pixels.
    for (const art of TOWN_ART.filter((a) => a.includes('-casa-'))) expect(manifest[art].y, art).toBeGreaterThan(110);
  });

  it('o número de casas segue o tipo, e só cidades e fortes têm muralha', () => {
    for (const type of TYPES) {
      const { decor, places } = townLayout(place, type);
      expect(decor.filter((o) => o.art.includes('-casa-'))).toHaveLength(TOWN_SIZE[type].houses);
      expect(decor.some((o) => o.art.includes('-muro-'))).toBe(!type.startsWith('vilarejo'));
      expect(places.map((p) => p.id)).toEqual(['mercado']);
    }
  });

  it('é sempre igual para a mesma localidade, e as construções não se encostam', () => {
    for (const type of TYPES) {
      const l = townLayout(place, type);
      expect(townLayout(place, type)).toEqual(l);
      const homes = l.decor.filter((o) => o.art.includes('-casa-'));
      const apart = (a: { tx: number; ty: number }, b: { tx: number; ty: number }) => Math.max(Math.abs(a.tx - b.tx), Math.abs(a.ty - b.ty));
      for (const [i, a] of homes.entries()) {
        for (const b of homes.slice(i + 1)) expect(apart(a, b), type).toBeGreaterThan(5);
        for (const b of [...l.places[0].objects, l.player]) expect(apart(a, b), type).toBeGreaterThan(4);
      }
    }
  });
});
