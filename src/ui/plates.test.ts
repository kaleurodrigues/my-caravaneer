import { expect, it } from 'vitest';
import { PLATE_VERSIONS, pickPlate } from './plates';

it('dá sempre a mesma chapa ao mesmo texto e não repete entre vizinhos', () => {
  const texts = ['Estatísticas', 'Contratar pessoal', 'Indústrias', 'Caravana', 'Partir'];
  const used = new Set<number>();
  for (const t of texts) used.add(pickPlate(t, used));
  expect(used.size).toBe(texts.length);
  expect(pickPlate('Partir', new Set())).toBe(pickPlate('Partir', new Set()));
});

it('fica dentro das versões que existem, mesmo com todas em uso', () => {
  const all = new Set(Array.from({ length: PLATE_VERSIONS }, (_, i) => i + 1));
  for (const t of ['a', 'Voltar', '']) {
    const n = pickPlate(t, all);
    expect(all.has(n)).toBe(true);
  }
});
