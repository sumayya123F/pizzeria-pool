import { describe, expect, it } from 'vitest';
import { BuilderStore } from '../src/state/store';
import { clearTaxiIntent, peekTaxiIntent, wantTaxi } from '../src/state/taxiIntent';
import { stopById } from '../src/game/drive';
import { fareFor } from '../src/game/taxi';

// the store hides the page's scrollbar while you're out in town
(globalThis as { document?: unknown }).document ??= { body: { style: {} } };

describe('getting to the taxi office', () => {
  it('goes straight in to start a shift (the Taxi driver job), then drives home from there', () => {
    const s = new BuilderStore();
    s.visitPlace('shop:Taxi');
    expect(s.state.trip).toBe('visit');
    expect(s.state.tripAt).toBe('shop:Taxi');
    s.leaveVisit();
    expect(s.state.trip).toBe('back');
    expect(s.state.tripTo).toBe('');
  });

  it('drives to a place picked on the map, and forgets it once you are there', () => {
    const s = new BuilderStore();
    s.driveToPlace('shop:Taxi');
    expect(s.state.trip).toBe('back');
    expect(s.state.tripTo).toBe('shop:Taxi');
    s.pullUpAt('shop:Taxi');
    expect(s.state.trip).toBe('visit');
    expect(s.state.tripTo).toBe('');
    // not somewhere you can't go in, and not while you're already out
    const t = new BuilderStore();
    t.driveToPlace('shop:Nowhere');
    expect(t.state.trip).toBe(null);
  });

  it('keeps a paid ride for the taxi office to read once', () => {
    const to = stopById('shop:Bank')!;
    wantTaxi({ m: 'ride', to: to.id, from: { x: 0, y: 0 }, fare: fareFor(1600) });
    expect(peekTaxiIntent()).toMatchObject({ m: 'ride', to: 'shop:Bank', fare: 4.5 });
    clearTaxiIntent();
    expect(peekTaxiIntent()).toBe(null);
  });
});
