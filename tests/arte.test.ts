import { existsSync } from 'node:fs';
import { PRODUCTS } from '../src/game/items/products';
import { itemById } from '../src/game/items/items';
import { TRANSPORT_SHEETS, headingOf, leadTransport, transportFrame } from '../src/game/items/transportSprites';
import { TRANSPORT_IDS } from '../src/game/items/transports';

describe('arte dos itens', () => {
  it('todo produto tem ícone, menos as armaduras', () => {
    const missing = PRODUCTS.map((p) => p.id).filter((id) => !(itemById(id)?.kind === 'armadura' && !itemById(id)?.worn) && !existsSync(`public/sprites/itens/${id}.png`));
    expect(missing).toEqual([]);
  });

  it('todo transporte tem folha, com as oito direções', () => {
    for (const id of TRANSPORT_IDS) {
      expect(existsSync(`public/sprites/transportes/${id}.png`)).toBe(true);
      expect(TRANSPORT_SHEETS[id].columns).toBeGreaterThanOrEqual(8);
      expect(transportFrame(id, 4).frame).toBe(4);
    }
  });

  it('no mapa vai na frente quem mais carrega, com a maior carroça', () => {
    expect(leadTransport({})).toBeNull();
    expect(leadTransport({ ovelha: 3 })).toBeNull();
    expect(leadTransport({ burro: 1, camelo: 1, 'carroca-pequena': 1, 'carroca-grande': 1 })).toEqual({ lead: 'camelo', cart: 'carroca-grande' });
    expect(leadTransport({ camelo: 1, 'carro-leve': 1, 'carroca-media': 1 })).toEqual({ lead: 'carro-leve' });
    expect([headingOf(1, 0), headingOf(0, 1), headingOf(-1, 0), headingOf(1, -1)]).toEqual([0, 2, 4, 7]);
  });
});
