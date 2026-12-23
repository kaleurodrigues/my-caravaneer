import { campToScreen } from '../camp/layout';
import { gameEvents } from '../events';
import { townLayout } from '../town/layout';
import type { TownPlaceId } from '../world/shops';
import type { WorldSession } from '../world/session';
import { DEPTH, IsoScene } from './IsoScene';

/** A localidade inteira numa tela, vista de longe, com um marcador sobre cada serviço. */
export class TownScene extends IsoScene {
  protected labelsOnHover = true;
  protected opensFar = true;

  constructor() {
    super('Town');
  }

  protected build(session: WorldSession) {
    if (import.meta.env.DEV) (globalThis as { __cidade?: TownScene }).__cidade = this;
    const place = session.cityHere!;
    const plan = townLayout(place, session.settlementType(place));
    for (const o of plan.decor) this.place(o.art, o.tx, o.ty);
    // As duas metades da muralha: uma atrás de todas as casas e outra na frente.
    if (plan.wall) {
      this.place(plan.wall[0], 0, 0).setDepth(DEPTH.shadow + 1);
      this.place(plan.wall[1], 0, 0).setDepth(DEPTH.night - 1);
    }
    for (const p of plan.places) {
      const building = this.place(p.object.art, p.object.tx, p.object.ty);
      const { x, y } = campToScreen(p.object.tx, p.object.ty);
      const pin = this.add.image(Math.round(x), Math.round(y) - 14, `pino-${p.id}`).setOrigin(0.5, 1).setDepth(DEPTH.fire + y / 100);
      this.addStation(p, [pin, building]);
    }
    return plan;
  }

  protected open(id: string): void {
    gameEvents.emit('town-open', id as TownPlaceId);
  }
}
