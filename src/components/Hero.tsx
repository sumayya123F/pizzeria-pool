import { lazy, Suspense, useState } from 'react';
import { inviteFromHash } from '../mp/nearby';
import { ChallengesHub } from '../challenges/Challenges';
import { BLOBS_REG, shapeVM } from '../data/ingredients';
import { makePortion, pieceTf, sortByLayer } from '../lib/scatter';
import { seeded, wobble } from '../lib/svg';
import type { PlacedPiece } from '../lib/types';
import { usePizzaBuilder } from '../state/usePizzaBuilder';
import { Shape } from './art';
import { MyHouseButton } from './room/HousePicker';

const MultiplayerHub = lazy(() => import('./mp/Multiplayer').then((m) => ({ default: m.MultiplayerHub })));

// Decorative hero pizza, built once with a fixed seed so it looks the same on every visit.
const HERO = (() => {
  const rnd = seeded(77);
  let pieces: PlacedPiece[] = [];
  for (const id of ['pepperoni', 'pepperoni', 'mushrooms', 'basil', 'black-olives']) pieces = pieces.concat(makePortion(id, null, pieces, rnd));
  const drops: [string, number, number][] = [['pepperoni', -30, -38], ['basil', 36, -10], ['tomato', -20, 34], ['green-peppers', 22, 40]];
  return {
    sauce: wobble(0, 0, 74, 2, 4, 48),
    cheese: wobble(0, 0, 68, 2.4, 5, 40),
    blobs: BLOBS_REG.slice(0, 10),
    pieces: sortByLayer(pieces).map((p) => shapeVM(p.ingredientId, pieceTf(p, 0.92))),
    drops: drops.map(([id, x, y], i) => shapeVM(id, `translate(${x} ${y}) rotate(${i * 70})`)),
  };
})();

/** The Play button is a real link to /play (search engines follow it); here it opens the game without reloading. */
function openGame(e: { preventDefault(): void; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean }) {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return; // a new tab: let the browser open /play
  e.preventDefault();
  window.history.pushState(null, '', '/play');
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function Hero() {
  const { store } = usePizzaBuilder();
  const [challenges, setChallenges] = useState(false);
  const [party, setParty] = useState(() => !!inviteFromHash(window.location.hash)); // an invite scanned with the camera
  return (
    <section aria-labelledby="hero-h">
      <div className="wrap hero">
        <div>
          <p className="eyebrow">Wood-fired · Built by you</p>
          <h1 id="hero-h" style={{ marginTop: 14 }}>Your Pizza.<br /><span>Your Rules.</span></h1>
          <p style={{ marginTop: 20, fontSize: 20, lineHeight: 1.5, color: 'var(--muted)', maxWidth: 520 }}>
            Drag, drop, and stack your favorite toppings, then we'll bake it fresh and deliver it hot.
          </p>
          <div className="hero-ctas">
            <button type="button" className="btn btn-primary btn-lg" onClick={() => store.scrollToId('build')}>Start Building 🍕</button>
            <a className="btn btn-ghost btn-lg" href="/play" onClick={openGame}>🎮 Play Slice Street</a>
            <button type="button" className="btn btn-ghost btn-lg" onClick={() => setParty(true)}>👥 Play with friends</button>
          </div>
          <div className="hero-ctas hero-play">
            <MyHouseButton size="lg" />
            <button type="button" className="btn btn-drinks btn-lg" onClick={() => setChallenges(true)}>🏆 Chef Challenges</button>
          </div>
          <p className="trust">
            <span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#C98A00" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z" /></svg>
              4.9 rating
            </span>
            <span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#E25822" aria-hidden="true"><path d="M12 2c1 4 5 5.5 5 11a5 5 0 0 1-10 0c0-2.5 1.2-4 2.5-5 .2 2 1.2 3 2.5 3-1-3 0-6 0-9z" /></svg>
              Wood-fired
            </span>
            <span>
              <svg width="20" height="18" viewBox="0 0 26 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 3h14v11H1zM15 7h5l4 4v3h-9z" /><circle cx="6" cy="16" r="2" /><circle cx="19" cy="16" r="2" /></svg>
              30-min delivery
            </span>
          </p>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-board" />
          <svg viewBox="-100 -100 200 200" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', filter: 'drop-shadow(0 14px 16px rgba(0,0,0,.35))' }}>
            <g className="hero-spin">
              <circle r="86" fill="#C4883F" />
              <circle r="83" fill="#D9A066" />
              <path d={HERO.sauce} fill="#C8321F" />
              <path d={HERO.cheese} fill="#FFE29A" opacity="0.7" />
              {HERO.blobs.map((b, i) => <path key={i} d={b.d} fill="#FFF1C6" opacity="0.9" />)}
              {HERO.pieces.map((v, i) => <Shape key={i} v={v} />)}
              {HERO.drops.map((v, i) => (
                <g key={i} transform={v.tf}>
                  <g className={`hdrop hd${i + 1}`}>
                    <path className="ev" d={v.ad} fill={v.af} stroke={v.as} />
                    {v.bd && <path className="ev" d={v.bd} fill={v.bf} />}
                  </g>
                </g>
              ))}
            </g>
          </svg>
        </div>
      </div>
      {challenges && <ChallengesHub onClose={() => setChallenges(false)} />}
      {party && <Suspense fallback={null}><MultiplayerHub onClose={() => setParty(false)} /></Suspense>}
    </section>
  );
}
