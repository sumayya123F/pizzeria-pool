import type { KeyboardEvent } from 'react';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { IS_APP } from '../../lib/env';
import { ShopCounter } from '../shop/ShopCounter';
import { BaseOptions } from './BaseOptions';
import { IngredientTray } from './IngredientTray';
import { OrderSummary } from './OrderSummary';
import { PizzaCanvas, PizzaTools } from './PizzaCanvas';

export function PizzaBuilder() {
  const { s, store } = usePizzaBuilder();

  // Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Ctrl+Y redo, while focus is in the builder.
  const onKey = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) store.redo();
      else store.undo();
    } else if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      store.redo();
    }
  };

  return (
    <section id="build" className="bld-sec" aria-labelledby="build-h" onKeyDown={onKey}>
      <div className="wrap">
        <div className="bld-head">
          <div>
            <p className="eyebrow">{s.shop ? 'Shop game' : 'The builder'}</p>
            <h2 id="build-h" className="sec-h">{s.shop ? 'Your pizza shop' : 'Build your pizza'}</h2>
            <p className="sec-sub" style={{ fontSize: 16 }}>
              {s.shop
                ? 'Customers line up and order. Build exactly what they ask for, then hand it over, bag it for pickup or send it out for delivery.'
                : 'Drag toppings onto the pizza, or tap a topping to add it. Drag a placed piece off the pizza to remove it.'}
            </p>
          </div>
          {!IS_APP && <div className="mode-switch" role="group" aria-label="What do you want to do?">
            <button type="button" className={'mode-o' + (s.shop ? ' on' : '')} aria-pressed={!!s.shop} onClick={() => !s.shop && store.startShift(1)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10h18v10H3z" /><path d="M5 10l2-6h10l2 6" /><path d="M10 20v-5h4v5" /></svg>
              Play the shop game
            </button>
            <button type="button" className={'mode-o' + (!s.shop ? ' on' : '')} aria-pressed={!s.shop} onClick={() => s.shop && store.exitShop()}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /><path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L22 7H6" /></svg>
              Order a real pizza
            </button>
          </div>}
        </div>
        <ShopCounter />
        <div className="bld">
          <div className="c-tray"><IngredientTray /></div>
          <div className="c-pizza">
            <BaseOptions />
            <PizzaCanvas />
            <PizzaTools />
          </div>
          <div className="c-sum"><OrderSummary /></div>
        </div>
      </div>
    </section>
  );
}
