import { Suspense, lazy, useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { SHOP_NAMES } from '../../game/drive';
import { OWN_SHOPS, TOWN_SHOPS, kindOfStop } from '../../game/town';
import { SITES, TOWN_NAME, type SiteBrand } from '../../game/shopsites';
import type { Look } from '../../game/shop';
import { fmt } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { trapFocus } from '../checkout/ReviewDialog';
import { Customer } from './Customer';
import { CoinIcon } from './ShopCounter';
import { BakeryMark } from '../../bakery/Mark';
import { StorePage, effectText } from './site/StorePage';

const ShopCounter = lazy(() => import('./counter/Counters').then((m) => ({ default: m.ShopCounter })));
import './site/site.css';

export type Page = 'home' | 'work' | 'shop' | 'about';
const PAGES: { id: Exclude<Page, 'home'>; label: string }[] = [{ id: 'work', label: 'Work here' }, { id: 'shop', label: 'Shop' }, { id: 'about', label: 'About' }];

/** The shop's logo mark: its own finished item in a round badge. */
export function LogoMark({ size = 56 }: { kind?: string; size?: number }) {
  return (
    <span className="ss-logo" style={{ width: size, height: size }} aria-hidden="true">
      <BakeryMark />
    </span>
  );
}

/**
 * Parked outside a shop in town and went in: the shop's own website, full screen. Its own header, pages and
 * footer, in its own colours; the bar along the top keeps you in the game (your wallet, and the drive on).
 * Loaded only when you go in (see MarketTrip).
 */
export default function ShopVisit() {
  const { s, store } = usePizzaBuilder();
  const kind = kindOfStop(s.tripAt);
  const shop = TOWN_SHOPS[kind];
  const brand = SITES[kind];
  const [page, setPage] = useState<Page>('home');
  const [workOpen, setWorkOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);

  const [counter, setCounter] = useState(false);
  const go = useCallback((p: Page) => {
    // shopping here: the bakery itself, from the customer's side of the counter
    if (p === 'shop') { setCounter(true); return; }
    setPage(p);
    if (p === 'work') setWorkOpen(true);
    scroller.current?.scrollTo({ top: 0, behavior: 'auto' });
    // move focus to the new page's heading, so screen readers start there
    window.setTimeout(() => root.current?.querySelector<HTMLElement>(`[data-page="${p}"] .ss-h1`)?.focus(), 30);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => root.current?.querySelector<HTMLElement>('[data-page="home"] .ss-h1')?.focus(), 60);
    return () => window.clearTimeout(t);
  }, [kind]);

  if (!shop || !brand) return null;
  const name = SHOP_NAMES[kind] ?? kind;
  const drive = (where: 'home' | 'market') => {
    if (where === 'home') store.driveBack();
    else store.driveToMarket();
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, () => {
    if (page !== 'home') go('home');
  });
  const c = brand.colors;
  const style = { '--b': c.brand, '--a': c.accent, '--t': c.tint, '--d': c.deep } as CSSProperties;

  return (
    <div ref={root} className={`ss-root ss-f-${brand.font} ss-p-${brand.pattern} ss-h-${brand.header}`} style={style} role="dialog" aria-modal="true" aria-labelledby="ss-name" onKeyDown={onKey}>
      <div className="ss-bar">
        <span className="ss-url" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
          {brand.domain}
        </span>
        <span className="ss-wallet" aria-label={`Your wallet: ${fmt(s.wallet)}`}><CoinIcon size={20} /> {fmt(s.wallet)}</span>
        <button type="button" className="ss-go" onClick={() => drive('market')} aria-label="Drive to the market">
          <span aria-hidden="true">🛒</span><span className="ss-go-l">Drive to the market</span><span className="ss-go-s" aria-hidden="true">Market</span>
        </button>
        <button type="button" className="ss-go home" onClick={() => drive('home')} aria-label="Drive back to Pizzeria Pool">
          <span aria-hidden="true">🚗</span><span className="ss-go-l">Drive back to Pizzeria Pool</span><span className="ss-go-s" aria-hidden="true">Pizzeria</span>
        </button>
      </div>

      <div className="ss-page" ref={scroller}>
        <header className="ss-head">
          <div className="ss-wrap ss-head-in">
            <button type="button" className="ss-brand" onClick={() => go('home')} aria-label={`${name}, front page`}>
              <LogoMark kind={kind} />
              <span className="ss-brand-t"><strong id="ss-name">{name}</strong><small>{brand.tagline}</small></span>
            </button>
            <nav className="ss-nav" aria-label={`${name} pages`}>
              {PAGES.map((p) => (
                <button key={p.id} type="button" className={'ss-nav-b' + (page === p.id ? ' on' : '')} aria-current={page === p.id ? 'page' : undefined} onClick={() => go(p.id)}>
                  {p.label}
                </button>
              ))}
            </nav>
          </div>
        </header>

        <main className="ss-main">
          {page === 'home' && <Home kind={kind} name={name} brand={brand} go={go} run={OWN_SHOPS[kind] === 'bakery' ? () => store.runBusiness(OWN_SHOPS[kind]) : undefined} />}
          {workOpen && (
            <div data-page="work" hidden={page !== 'work'}>
              <RunIt name={name} brand={brand} keeper={shop.keeper} go={go} run={() => store.runBusiness(OWN_SHOPS[kind])} />
            </div>
          )}
          {page === 'shop' && <div data-page="shop"><StorePage kind={kind} name={name} brand={brand} onWork={() => go('work')} /></div>}
          {page === 'about' && <About kind={kind} name={name} brand={brand} go={go} />}
        </main>

        <footer className="ss-foot">
          <div className="ss-wrap ss-foot-in">
            <div className="ss-foot-brand">
              <LogoMark kind={kind} size={44} />
              <div><strong>{name}</strong><span>{brand.about.address}, {TOWN_NAME}</span><span>{brand.about.hours}</span></div>
            </div>
            <nav className="ss-foot-nav" aria-label="More pages">
              {PAGES.map((p) => <button key={p.id} type="button" onClick={() => go(p.id)}>{p.label}</button>)}
            </nav>
            <p className="ss-foot-note">One of the shops on {TOWN_NAME}. Your car is parked outside.</p>
          </div>
        </footer>
      </div>
      {counter && (
        <Suspense fallback={null}>
          <ShopCounter kind={kind} onLeave={() => setCounter(false)} leaveLabel="◀ Done"
            api={{ wallet: s.wallet, spend: store.spendWallet, rep: (n) => store.townGift({ kind: 'rep', n }), sfx: (x) => store.sfx(x), say: (t) => store.say(t) }}
            takeaway={shop.goods.map((g) => ({ id: g.id, name: g.name, emoji: g.emoji, price: g.price, desc: effectText(g.effect), buy: () => store.checkoutInTown(kind, { [g.id]: 1 }) }))} />
        </Suspense>
      )}
    </div>
  );
}

/* ---------- the front page ---------- */

// Bakery Bay: running the bakery is the main thing to do here, so the big button opens it straight away.
const RUN_STYLE: CSSProperties = { minHeight: 60, padding: '0 30px', fontSize: 19, boxShadow: '0 6px 0 rgba(0,0,0,.22), 0 10px 24px rgba(0,0,0,.18)' };
function Home({ kind, name, brand, go, run }: { kind: string; name: string; brand: SiteBrand; go: (p: Page) => void; run?: () => void }) {
  const shop = TOWN_SHOPS[kind];
  return (
    <div data-page="home">
      <section className="ss-hero">
        <div className="ss-wrap ss-hero-in">
          <div className="ss-hero-t">
            <p className="ss-eyebrow">{brand.about.address} · {TOWN_NAME}</p>
            <h1 className="ss-h1" tabIndex={-1}>{brand.hero.title}</h1>
            <p className="ss-lead">{brand.hero.sub}</p>
            <div className="ss-row">
              {/* your own shop: work a shift, or come in as a customer */}
              {run
                ? <button type="button" className="ss-btn" style={RUN_STYLE} onClick={run}>🧑‍🍳 Work a shift</button>
                : <button type="button" className="ss-btn" onClick={() => go('work')}>🧑‍🍳 Work a shift</button>}
              <button type="button" className="ss-btn alt" style={run ? RUN_STYLE : undefined} onClick={() => go('shop')}>🛍️ Be a customer</button>
            </div>
          </div>
          <div className="ss-hero-art">
            <div className="ss-keeper"><Customer look={shop.keeper.look} mood="happy" size={150} /></div>
            <div className="ss-desk" aria-hidden="true" />
            <div className="ss-stand"><BakeryMark label={`A croissant from ${name}`} /></div>
            <p className="ss-say"><strong>{shop.keeper.name}, {brand.role.toLowerCase()}</strong>“{shop.hello}”</p>
          </div>
        </div>
      </section>

      <section className="ss-sec" aria-labelledby="ss-what">
        <div className="ss-wrap">
          <h2 id="ss-what" className="ss-h2">At {name} today</h2>
          <div className="ss-cards">
            <button type="button" className="ss-card" onClick={() => go('work')}>
              <span className="ss-card-k">Work here</span>
              <strong>Run {name}</strong>
              <span>{brand.workPitch}</span>
              <span className="ss-card-go" aria-hidden="true">How →</span>
            </button>
            <button type="button" className="ss-card" onClick={() => go('shop')}>
              <span className="ss-card-k">Shop</span>
              <strong>{shop.goods.length} things for your pizzeria</strong>
              <span>{brand.shopPitch}</span>
              <span className="ss-card-emo" aria-hidden="true">{shop.goods.slice(0, 4).map((g) => g.emoji).join(' ')}</span>
            </button>
            <button type="button" className="ss-card" onClick={() => go('about')}>
              <span className="ss-card-k">About</span>
              <strong>Meet {shop.keeper.name}</strong>
              <span>{brand.about.fact}</span>
              <span className="ss-card-go" aria-hidden="true">Read more →</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ---------- a shop you run yourself (Bakery Bay): no shift here, it's on the title screen ---------- */

function RunIt({ name, brand, keeper, go, run }: { name: string; brand: SiteBrand; keeper: { name: string; look: Look }; go: (p: Page) => void; run: () => void }) {
  return (
    <section className="ss-sec ss-about">
      <div className="ss-wrap ss-about-in">
        <div>
          <p className="ss-eyebrow">Work here</p>
          <h1 className="ss-h1" tabIndex={-1}>Run {name} yourself</h1>
          <p className="ss-lead">{brand.workPitch}</p>
          <p className="ss-fact"><strong>Your money is shared:</strong> what you earn baking, you can spend anywhere in town.</p>
          <div className="ss-row">
            <button type="button" className="ss-btn" onClick={run}>Open {name} now</button>
            <button type="button" className="ss-btn alt" onClick={() => go('shop')}>Browse the shop</button>
          </div>
        </div>
        <aside className="ss-info" aria-label={`${keeper.name}, ${brand.role.toLowerCase()}`}>
          <div className="ss-info-keeper"><Customer look={keeper.look} mood="happy" size={90} /><p><strong>{keeper.name}</strong><span>{brand.role}</span></p></div>
          <p>“Come and bake with me! I’ll show you everything: kneading, the ovens, and birthday cakes.”</p>
        </aside>
      </div>
    </section>
  );
}

/* ---------- about us ---------- */

function About({ kind, name, brand, go }: { kind: string; name: string; brand: SiteBrand; go: (p: Page) => void }) {
  const shop = TOWN_SHOPS[kind];
  return (
    <div data-page="about">
      <section className="ss-sec ss-about">
        <div className="ss-wrap ss-about-in">
          <div>
            <p className="ss-eyebrow">About us</p>
            <h1 className="ss-h1" tabIndex={-1}>The story of {name}</h1>
            <p className="ss-lead">{brand.about.story}</p>
            <p className="ss-fact"><strong>Did you know?</strong> {brand.about.fact}</p>
            <div className="ss-row"><button type="button" className="ss-btn" onClick={() => go('work')}>Bake with us</button></div>
          </div>
          <aside className="ss-info" aria-label="Visit us">
            <div className="ss-info-keeper"><Customer look={shop.keeper.look} mood="happy" size={90} /><p><strong>{shop.keeper.name}</strong><span>{brand.role}</span></p></div>
            <dl>
              <dt>Find us</dt><dd>{brand.about.address}, {TOWN_NAME}</dd>
              <dt>Open</dt><dd>{brand.about.hours}</dd>
              <dt>On the web</dt><dd>{brand.domain}</dd>
            </dl>
          </aside>
        </div>
      </section>
    </div>
  );
}
