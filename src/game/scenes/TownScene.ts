import { TOWN_VIEW, townLayout, type TownPlaceId } from '../town/layout';
import { gameEvents } from '../events';
import type { WorldSession } from '../world/session';
import { IsoScene } from './IsoScene';

/** Dentro de uma localidade, em visão isométrica: cada lugar que se pode usar abre ao ser clicado. */
export class TownScene extends IsoScene {
  protected readonly view = TOWN_VIEW;

  constructor() {
    super('Town');
  }

  protected build(session: WorldSession) {
    if (import.meta.env.DEV) (globalThis as { __cidade?: TownScene }).__cidade = this;
    const place = session.cityHere!;
    const plan = townLayout(place, session.settlementType(place));
    for (const o of plan.decor) this.place(o.art, o.tx, o.ty);
    for (const p of plan.places) this.addStation(p, p.objects.map((o) => this.place(o.art, o.tx, o.ty)));
    void this.placePlayer(plan.player);
    return plan;
  }

  protected open(id: string): void {
    gameEvents.emit('town-open', id as TownPlaceId);
  }
}
