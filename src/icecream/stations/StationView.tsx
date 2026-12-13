import type { StationCtx, StationResult } from '../kit';
import type { OrderItem } from '../orders';
import { DipStation } from './DipStation';
import { LollyStation } from './LollyStation';
import { SauceStation } from './SauceStation';
import { ScoopStation } from './ScoopStation';
import { ShakeStation } from './ShakeStation';
import { SundaeStation } from './SundaeStation';
import { SwirlStation } from './SwirlStation';

/**
 * Any order item, at the station that makes it. Give it an item and a context; it calls `onDone` with what
 * was made and how well. It knows nothing about the counter, so a van window can host it too.
 */
export function StationView({ item, ctx, onDone }: { item: OrderItem; ctx: StationCtx; onDone: (r: StationResult) => void }) {
  switch (item.kind) {
    case 'scoop': return <ScoopStation item={item} ctx={ctx} onDone={onDone} />;
    case 'swirl': return <SwirlStation item={item} ctx={ctx} onDone={onDone} />;
    case 'sauce': return <SauceStation item={item} ctx={ctx} onDone={onDone} />;
    case 'dip': return <DipStation item={item} ctx={ctx} onDone={onDone} />;
    case 'sundae': return <SundaeStation item={item} ctx={ctx} onDone={onDone} />;
    case 'shake': return <ShakeStation item={item} ctx={ctx} onDone={onDone} />;
    case 'lolly': return <LollyStation item={item} ctx={ctx} onDone={onDone} />;
    default: return <p className="ic-idle">This station isn’t open yet.</p>;
  }
}
