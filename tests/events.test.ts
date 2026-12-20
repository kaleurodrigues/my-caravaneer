import { EventBus } from '../src/game/events';

describe('EventBus', () => {
  it('entrega o payload e permite cancelar a inscrição', () => {
    const bus = new EventBus<{ ping: number; done: void }>();
    const received: number[] = [];
    const off = bus.on('ping', (n) => received.push(n));
    bus.emit('ping', 1);
    off();
    bus.emit('ping', 2);
    expect(received).toEqual([1]);
  });

  it('aceita eventos sem payload', () => {
    const bus = new EventBus<{ done: void }>();
    let calls = 0;
    bus.on('done', () => calls++);
    bus.emit('done');
    expect(calls).toBe(1);
  });
});
