import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { SHOP_NAMES } from '../../game/drive';
import { TOWN_SHOPS, kindOfStop } from '../../game/town';
import { GAMES } from '../../game/shopgames';
import { SITES, TOWN_NAME, type SiteBrand } from '../../game/shopsites';
import type { Look } from '../../game/shop';
import { fmt } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { trapFocus } from '../checkout/ReviewDialog';
import { Customer } from './Customer';
import { CoinIcon } from './ShopCounter';
import { ItemArt } from './site/art';
import { WorkGame } from './site/WorkGame';
import { BakeryMark } from '../../bakery/Mark';
import { StorePage } from './site/StorePage';
import './site/site.css';

export type Page = 'home' | 'work' | 'shop' | 'about';
const PAGES: { id: Exclude<Page, 'home'>; label: string }[] = [{ id: 'work', label: 'Work here' }, { id: 'shop', label: 'Shop' }, { id: 'about', label: 'About' }];

/** The shop's logo mark: its own finished item in a round badge. */
export function LogoMark({ kind, size = 56 }: { kind: string; size?: number }) {
  return (
    <span className="ss-logo" style={{ width: size, height: size }} aria-hidden="true">
      {GAMES[kind] ? <ItemArt kind={kind} b={GAMES[kind].sample} /> : <BakeryMark />}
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
  const def = GAMES[kind];
  const [page, setPage] = useState<Page>('home');
  const [workOpen, setWorkOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [leave, setLeave] = useState<null | 'home' | 'market'>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const stay = useRef<HTMLButtonElement>(null);

  const go = useCallback((p: Page) => {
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
  useEffect(() => { if (leave) stay.current?.focus(); }, [leave]);

  if (!shop || !brand) return null;
  const name = SHOP_NAMES[kind] ?? kind;
  const worked = s.tripDone.includes('work:' + kind);
  const drive = (where: 'home' | 'market') => {
    if (playing && !leave) { setLeave(where); return; }
    setLeave(null);
    if (where === 'home') store.driveBack();
    else store.driveToMarket();
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, () => {
    if (leave) setLeave(null);
    else if (page !== 'home' && !playing) go('home');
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
                  {p.label}{p.id === 'work' && playing && <><span className="ss-dot" aria-hidden="true" /><span className="vh"> (shift in progress)</span></>}
                </button>
              ))}
            </nav>
          </div>
        </header>

        <main className="ss-main">
          {page === 'home' && <Home kind={kind} name={name} brand={brand} worked={worked} go={go} />}
          {workOpen && (
            <div data-page="work" hidden={page !== 'work'}>
              {def ? <WorkGame kind={kind} name={name} active={page === 'work'} worked={worked} onPlaying={setPlaying} onShop={() => go('shop')} onHome={() => go('home')} />
                : <RunIt name={name} brand={brand} keeper={shop.keeper} go={go} />}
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

      {leave && (
        <div className="ss-confirm-bd">
          <div className="ss-confirm" role="alertdialog" aria-modal="true" aria-labelledby="ss-leave-h" aria-describedby="ss-leave-d">
            <h2 id="ss-leave-h">Leave in the middle of a shift?</h2>
            <p id="ss-leave-d">The customers are still waiting. If you go now, you won’t be paid for this shift.</p>
            <div className="ss-row">
              <button ref={stay} type="button" className="btn btn-primary" onClick={() => setLeave(null)}>Stay and finish</button>
              <button type="button" className="btn btn-ghost" onClick={() => drive(leave)}>{leave === 'home' ? 'Drive back anyway' : 'Go to the market anyway'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- the front page ---------- */

function Home({ kind, name, brand, worked, go }: { kind: string; name: string; brand: SiteBrand; worked: boolean; go: (p: Page) => void }) {
  const shop = TOWN_SHOPS[kind];
  const def = GAMES[kind];
  return (
    <div data-page="home">
      <section className="ss-hero">
        <div className="ss-wrap ss-hero-in">
          <div className="ss-hero-t">
            <p className="ss-eyebrow">{brand.about.address} · {TOWN_NAME}</p>
            <h1 className="ss-h1" tabIndex={-1}>{brand.hero.title}</h1>
            <p className="ss-lead">{brand.hero.sub}</p>
            <div className="ss-row">
              <button type="button" className="ss-btn" onClick={() => go('work')}>{!def ? 'Run this bakery' : worked ? 'Play the shop game' : 'Work a shift'}</button>
              <button type="button" className="ss-btn alt" onClick={() => go('shop')}>Browse the shop</button>
            </div>
          </div>
          <div className="ss-hero-art">
            <div className="ss-keeper"><Customer look={shop.keeper.look} mood="happy" size={150} /></div>
            <div className="ss-desk" aria-hidden="true" />
            <div className="ss-stand">{def ? <ItemArt kind={kind} b={def.sample} label={`A ${def.thing} from ${name}`} /> : <BakeryMark label={`A croissant from ${name}`} />}</div>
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
              <strong>{def ? def.title : `Run ${name}`}</strong>
              <span>{brand.workPitch} {!def ? '' : worked ? 'You already worked here this trip, so another shift is just for fun.' : 'Earn real money for your wallet.'}</span>
              <span className="ss-card-go" aria-hidden="true">{def ? 'Start →' : 'How →'}</span>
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

function RunIt({ name, brand, keeper, go }: { name: string; brand: SiteBrand; keeper: { name: string; look: Look }; go: (p: Page) => void }) {
  return (
    <section className="ss-sec ss-about">
      <div className="ss-wrap ss-about-in">
        <div>
          <p className="ss-eyebrow">Work here</p>
          <h1 className="ss-h1" tabIndex={-1}>Run {name} yourself</h1>
          <p className="ss-lead">{brand.workPitch}</p>
          <p className="ss-fact"><strong>How?</strong> Drive back, go to the title screen and pick <strong>{name}</strong> in the shop picker. {keeper.name} will meet you at the ovens at dawn. Your money is shared, so what you earn there you can spend here.</p>
          <div className="ss-row">
            <button type="button" className="ss-btn" onClick={() => go('shop')}>Browse the shop</button>
            <button type="button" className="ss-btn alt" onClick={() => go('about')}>Meet {keeper.name}</button>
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
            <div className="ss-row"><button type="button" className="ss-btn" onClick={() => go('work')}>Help out behind the counter</button></div>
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
