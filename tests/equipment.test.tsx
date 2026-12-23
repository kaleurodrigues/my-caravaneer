import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import { act } from 'react';
import { gameEvents } from '../src/game/events';
import { CALIBERS } from '../src/game/items/catalog';
import { EQUIP_SLOTS, ITEMS, ITEM_KINDS, START_EQUIPMENT, START_ITEMS, cargoList, equipItem, itemById, unequipSlot, wearable, wornLayers } from '../src/game/items/items';
import { FACTION_ARMS } from '../src/game/world/shops';
import { SKILLS } from '../src/game/characters/stats';
import { WorldSession } from '../src/game/world/session';
import { createNewGameState, type GameState } from '../src/save/saveManager';
import { CampHud } from '../src/ui/CampHud';

afterEach(cleanup);

describe('equipamento', () => {
  it('todo item de vestir tem ícone, campo válido e desenho nos dois corpos', () => {
    const { bodies } = JSON.parse(readFileSync('public/sprites/personagens/manifest.json', 'utf8'));
    expect(ITEMS.filter(wearable).map((i) => i.id)).toEqual(['camisa-lona', 'armadura-sucata', 'calca-lona', 'rifle-sucata']);
    for (const i of ITEMS.filter(wearable)) {
      for (const b of ['masculino', 'feminino']) {
        const file = bodies[b].layers[i.worn.layer][i.worn.option].parado;
        expect(existsSync(`public/sprites/personagens/${file}`)).toBe(true);
      }
      expect(existsSync(`public/sprites/itens/${i.id}.png`)).toBe(true);
      expect(EQUIP_SLOTS.some((s) => s.id === i.slot)).toBe(true);
    }
    for (const id of [...Object.keys(START_ITEMS), ...Object.values(START_EQUIPMENT)]) expect(itemById(id)).toBeDefined();
  });

  it('os itens sem arte existem com tipo, peso e preço, mas ainda não podem ser equipados', () => {
    expect(ITEMS.length).toBe(152);
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const i of ITEMS) {
      expect(ITEM_KINDS[i.kind], i.id).toBeDefined();
      expect(i.weight, i.id).toBeGreaterThan(0);
      expect(i.price, i.id).toBeGreaterThan(0);
      expect(i.name && i.description, i.id).toBeTruthy();
      if (i.slot) expect(EQUIP_SLOTS.some((s) => s.id === i.slot), i.id).toBe(true);
    }
    // Toda arma de longe tem munição do calibre dela, e toda munição serve em alguma arma.
    const guns = ITEMS.filter((i) => i.kind === 'arma-distancia' && i.ammo);
    const ammo = ITEMS.filter((i) => i.kind === 'municao');
    expect(guns.length).toBe(28);
    for (const g of guns) expect(ammo.some((a) => a.caliber === g.ammo), g.id).toBe(true);
    for (const a of ammo) expect(CALIBERS[a.caliber!] && guns.some((g) => g.ammo === a.caliber), a.id).toBeTruthy();
    // Vão para a carga e pesam, mas o boneco só veste o que tem desenho.
    const cargo = { katana: 1, 'capacete-militar': 1, '9mm-fmj': 30 };
    const worn = { ...START_EQUIPMENT };
    expect(equipItem(cargo, worn, 'katana')).toBe(false);
    expect(equipItem(cargo, worn, 'capacete-militar')).toBe(false);
    expect(worn).toEqual(START_EQUIPMENT);
    expect(cargoList(cargo).map((c) => c.item.id)).toEqual(['capacete-militar', 'katana', '9mm-fmj']);
  });

  it('as lojas de armas só listam itens de arma que existem, e o que é raro não está em nenhuma', () => {
    const arms = ['armadura', 'arma-branca', 'arma-distancia', 'explosivo', 'municao', 'acessorio'];
    const sold = new Set<string>();
    for (const list of Object.values(FACTION_ARMS))
      for (const [id, level] of Object.entries(list)) {
        const item = itemById(id);
        expect(item && arms.includes(item.kind), id).toBe(true);
        expect(item!.rare, id).toBeFalsy();
        expect([1, 2, 3]).toContain(level);
        sold.add(id);
      }
    // Quem vende uma arma de longe vende também munição para ela, no mesmo nível ou antes.
    for (const [faction, list] of Object.entries(FACTION_ARMS))
      for (const [id, level] of Object.entries(list)) {
        const gun = itemById(id)!;
        if (gun.kind !== 'arma-distancia' || !gun.ammo) continue;
        expect(Object.entries(list).some(([other, l]) => itemById(other)!.caliber === gun.ammo && l <= level), `${faction}/${id}`).toBe(true);
      }
    const missing = ITEMS.filter((i) => arms.includes(i.kind) && !i.rare && !sold.has(i.id)).map((i) => i.id);
    expect(missing).toEqual([]);
  });

  it('equipar tira da carga e devolve o que estava no campo', () => {
    const cargo = { 'armadura-sucata': 2 };
    const worn = { ...START_EQUIPMENT };
    expect(equipItem(cargo, worn, 'armadura-sucata')).toBe(true);
    expect(worn.tronco).toBe('armadura-sucata');
    expect(cargo).toEqual({ 'armadura-sucata': 1, 'camisa-lona': 1 });
    // Trocar por um igual não cria nem perde item.
    expect(equipItem(cargo, worn, 'armadura-sucata')).toBe(true);
    expect(cargo).toEqual({ 'armadura-sucata': 1, 'camisa-lona': 1 });
    expect(equipItem(cargo, worn, 'rifle-sucata')).toBe(false);
    expect(unequipSlot(cargo, worn, 'tronco')).toBe(true);
    expect(unequipSlot(cargo, worn, 'tronco')).toBe(false);
    expect(cargo).toEqual({ 'armadura-sucata': 2, 'camisa-lona': 1 });
  });

  it('toda peça vestível tem andando e parado do PixelLab, menos as marcadas como paradas', () => {
    const { bodies, still } = JSON.parse(readFileSync('public/sprites/personagens/manifest.json', 'utf8'));
    for (const body of ['masculino', 'feminino'])
      for (const { worn } of ITEMS)
        if (worn) expect(Object.keys(bodies[body].layers[worn.layer][worn.option]).sort()).toEqual(still.includes(`${body}/${worn.option}`) ? ['parado'] : ['andando', 'parado']);
  });

  it('a roupa desenhada no corpo segue o equipamento', () => {
    expect(wornLayers(START_EQUIPMENT)).toEqual({ camisa: 'inicial', calca: 'inicial' });
    expect(wornLayers({})).toEqual({});
    expect(wornLayers({ tronco: 'armadura-sucata', maos: 'rifle-sucata' })).toEqual({ camisa: 'armadura-sucata', maos: 'rifle-sucata' });
  });

  it('saves antigos ganham roupa e itens, e cada jogo tem a sua cópia', () => {
    const a = new WorldSession(createNewGameState(), () => {});
    expect(a.members).toHaveLength(1);
    a.devItems();
    expect(a.equip(0, 'rifle-sucata')).toBe(true);
    const b = new WorldSession(createNewGameState(), () => {});
    expect(b.members[0].equipment).toEqual(START_EQUIPMENT);
    expect(b.items).toEqual(START_ITEMS);
    // Item que não existe mais: volta ao conjunto inicial.
    const old = new WorldSession({ ...createNewGameState(), items: { turbante: 1 } }, () => {});
    expect(old.items).toEqual(START_ITEMS);
    expect(old.members[0].equipment).toEqual(START_EQUIPMENT);
  });

  it('a tela mostra status, atributos iniciais e todas as perícias do membro', () => {
    const session = new WorldSession(createNewGameState(), () => {});
    session.members[0].status = { saude: 40 };
    session.members[0].skills = { rifles: 5 };
    render(<CampHud session={session} onLeave={() => {}} />);
    act(() => gameEvents.emit('camp-open', 'equipamento'));
    const stats = screen.getByRole('region', { name: 'Atributos' }).textContent!;
    for (const t of ['Saúde40/90', 'Moral70/100', 'AP8/8', 'Vigor4', 'Astúcia4', 'Rifles17', 'Visão12']) expect(stats).toContain(t);
    expect(SKILLS).toHaveLength(22);
    expect(new Set(SKILLS.map((s) => s.id)).size).toBe(22);
    for (const s of SKILLS) expect(stats).toContain(s.label);
  });

  it('dev dá XP, e os pontos só valem depois de confirmar', () => {
    let saved: GameState | null = null;
    const session = new WorldSession(createNewGameState(), (s) => (saved = JSON.parse(JSON.stringify(s))));
    render(<CampHud session={session} onLeave={() => {}} />);
    act(() => gameEvents.emit('camp-open', 'equipamento'));
    expect(screen.queryByRole('button', { name: 'Distribuir pontos' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '+1000 XP' })); // Astúcia 4: 1200, nível 5
    const stats = () => screen.getByRole('region', { name: 'Atributos' }).textContent!;
    expect(stats()).toContain('Nível 5');
    fireEvent.click(screen.getByRole('button', { name: 'Distribuir pontos' }));
    expect(stats()).toContain('Pontos de atributo1');
    expect(stats()).toContain('Pontos de perícia40');
    fireEvent.click(screen.getByRole('button', { name: 'Pôr ponto em Pontaria' }));
    expect(screen.getByRole('button', { name: 'Pôr ponto em Vigor' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: 'Pôr ponto em Rifles' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pôr ponto em Rifles' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar ponto de Rifles' }));
    expect(session.members[0].attributes.pontaria).toBe(4);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(saved!.player).toMatchObject({ xp: 1200, attributes: { pontaria: 5 }, skills: { rifles: 1 }, spent: { attribute: 1, skill: 1 } });
    expect(stats()).toContain('Rifles15'); // 12 + 2 da Pontaria + 1
    fireEvent.click(screen.getByRole('button', { name: 'Distribuir pontos' }));
    expect(stats()).toContain('Pontos de perícia39');
    fireEvent.click(screen.getByRole('button', { name: 'Pôr ponto em Caça' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(session.members[0].spent).toEqual({ attribute: 1, skill: 1 });
  });

  it('a tela equipa, retira, filtra pelo campo e grava no save', () => {
    let saved: GameState | null = null;
    const session = new WorldSession(createNewGameState(), (s) => (saved = JSON.parse(JSON.stringify(s))));
    render(<CampHud session={session} onLeave={() => {}} />);
    act(() => gameEvents.emit('camp-open', 'equipamento'));
    fireEvent.click(screen.getByRole('button', { name: '+itens' }));
    delete session.items['camisa-lona'];
    session.items['rifle-sucata'] = 1;
    fireEvent.click(screen.getByRole('button', { name: 'Armadura de sucata' }));
    fireEvent.click(screen.getByRole('button', { name: 'Equipar' }));
    expect(screen.getByRole('button', { name: 'Tronco: Armadura de sucata' })).toBeTruthy();
    expect(saved!.player!.equipment!.tronco).toBe('armadura-sucata');
    expect(saved!.items!['camisa-lona']).toBe(1);

    fireEvent.click(screen.getByRole('button', { name: 'Tronco: Armadura de sucata' }));
    expect(screen.getByRole('button', { name: 'Camisa de lona' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Rifle de sucata' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retirar' }));
    expect(screen.getByRole('button', { name: 'Tronco: vazio' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar todos' }));
    fireEvent.doubleClick(screen.getByRole('button', { name: 'Rifle de sucata' }));
    expect(screen.getByRole('button', { name: 'Mãos: Rifle de sucata' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
