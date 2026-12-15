import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ChallengesHub } from '../../challenges/Challenges';
import { levelOf } from '../../game/kitchen';
import { reviewSummary } from '../../game/reviews';
import { fmt } from '../../lib/svg';
import type { RoomTab } from '../../state/store';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { trapFocus } from '../checkout/ReviewDialog';
import { MenuWriter } from './MenuWriter';
import { Photos } from './Photos';
import { ShopChallenges, ShopReviews } from './ShopBoards';
import { BUSINESS_BY, lastBusiness } from '../../businesses';
import { Bookshelf } from './Bookshelf';
import { useShelf } from '../../state/books';
import { HomeButton } from './RoomButton';
import { HousePickerDialog } from './HousePicker';
import { HOUSE_BY } from '../../game/drive';
import { useMyHouse } from '../../state/house';
import { homeAt } from '../../mp/homes';
import { useTownStay } from '../drive/TownTogether';
import { myCar } from '../../state/garage';
import { RoomScene, type Spot } from './RoomScene';
import { getGallery } from './gallery';
import { SliceMapsLayer } from '../phone/PhoneButton';
import { webglAvailable } from '../drive/worldStyle';
import { lsGet, lsSet } from '../../lib/storage';
import { leftHouse } from '../house/HouseWalk';
import type { SpotId } from '../../game/home';
import './room.css';
import { Pic } from '../ui/Pic';
import { usePets } from '../../state/pets';
import { walkers } from '../../game/pets';

const HouseWalk = lazy(() => import('../house/HouseWalk'));
/** 'list' to see your house as the old list of tiles instead of walking round it. */
export const HOUSE_VIEW_KEY = 'pp-house-view';

const MultiplayerHub = lazy(() => import('../mp/Multiplayer').then((m) => ({ default: m.MultiplayerHub })));

const PAGES: Record<Exclude<RoomTab, 'hub'>, { title: string; blurb: string }> = {
  reviews: { title: 'Customer reviews', blurb: 'What people said about their visit' },
  photos: { title: 'Photo album', blurb: 'Every photo you took in Photo mode' },
  menu: { title: 'Write a new menu', blurb: 'Your own pizzas, on the menu board' },
  books: { title: 'My books', blurb: 'Books from the library, to read at home' },
  challenges: { title: 'Challenges', blurb: 'Your best scores, shop by shop' },
};

/** How many photos are in the album (for the tile), kept up to date. */
function usePhotoCount(active: boolean) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    let off = () => {};
    getGallery().then((g) => {
      if (!live) return;
      const load = () => g.list().then((l) => { if (live) setN(l.length); });
      off = g.subscribe(load);
      load();
    });
    return () => { live = false; off(); };
  }, [active]);
  return n;
}

function Tile({ title, sub, onClick, tone, pressed, id }: { title: string; sub?: ReactNode; onClick: () => void; tone: string; pressed?: boolean; id?: string }) {
  return (
    <button type="button" className={'rm-tile ' + tone} onClick={onClick} aria-pressed={pressed} data-tile={id}>
      <Pic className="rm-tile-e" name={title} />
      <span className="rm-tile-t">{title}</span>
      {sub && <span className="rm-tile-s">{sub}</span>}
    </button>
  );
}

/**
 * Your room (in your house in town in the game; the shop's back room on the website): a cosy hub with doors to reviews, the market, the photo album,
 * the menu writer, your bookshelf, Chef Challenges, the Chef's book, decorating and playing with friends.
 * Mounted once per app; opened with store.openRoom() (see RoomButton).
 */
export function RoomHub() {
  const { s, store } = usePizzaBuilder();
  const tab = s.room;
  const open = tab !== null;
  const [challenges, setChallenges] = useState(false);
  const [party, setParty] = useState(false);
  const [moving, setMoving] = useState(false);
  const [maps, setMaps] = useState(false);
  // the reviews board and the trophy shelf show the shop you work in (pick another to see its)
  const [shop, setShop] = useState(lastBusiness);
  useEffect(() => { if (open) setShop(lastBusiness()); }, [open]);
  const house = HOUSE_BY[useMyHouse()];
  // in your house: you're at home in town (your car outside), so friends see it on the map and can visit
  useTownStay(open && house && !s.trip ? homeAt(house.id) : null, myCar(s.owned));
  const box = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<Element | null>(null);
  const lastTile = useRef<string>('');
  const walkPets = walkers(usePets());
  const photos = usePhotoCount(open);
  const shelf = useShelf();
  const [walk, setWalk] = useState(() => lsGet(HOUSE_VIEW_KEY) !== 'list' && webglAvailable());
  const pickView = (w: boolean) => { setWalk(w); lsSet(HOUSE_VIEW_KEY, w ? 'walk' : 'list'); };
  // left the house (closed the room): next time you arrive outside the front door
  useEffect(() => { if (!open) leftHouse(); }, [open]);

  // remember what opened the room, lock the page scroll, and give focus back on close
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
      const el = opener.current as HTMLElement | null;
      if (el && document.contains(el)) el.focus({ preventScroll: true });
    };
  }, [open]);
  // each page starts at the top with its heading focused; back on the hub, focus the tile you came from
  useEffect(() => {
    if (!tab) return;
    box.current?.scrollTo?.(0, 0);
    if (tab === 'hub' && lastTile.current) box.current?.querySelector<HTMLElement>(`[data-tile="${lastTile.current}"]`)?.focus();
    else heading.current?.focus({ preventScroll: true });
  }, [tab]);

  // back from the market, the Chef's book, decorating or photo mode: focus the tile you used
  const away = !!s.trip || !!s.book || s.decorOpen || s.photoOpen;
  useEffect(() => {
    if (!open || away) return;
    const a = document.activeElement;
    if (a && a !== document.body && box.current?.contains(a)) return;
    const t = box.current?.querySelector<HTMLElement>(`[data-tile="${lastTile.current}"]`);
    (t ?? heading.current)?.focus({ preventScroll: true });
  }, [away]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!tab) return null;
  const sub = tab !== 'hub' ? PAGES[tab] : null;
  const inShop = !!s.shop && !s.shop.over;
  const goto = (t: RoomTab) => { if (tab === 'hub') lastTile.current = t; store.setRoomTab(t); };
  const fromTile = (id: string, fn: () => void) => () => { lastTile.current = id; fn(); };
  const back = () => (tab === 'hub' ? store.closeRoom() : store.setRoomTab('hub'));
  const nested = challenges || party || moving || maps;
  const walking = tab === 'hub' && !!house && walk && !away;
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => { if (!nested && !(walking && e.key === 'Escape')) trapFocus(e, back); };
  const sum = reviewSummary(s.profile.reviews);
  const spots: Record<Spot, () => void> = {
    reviews: () => goto('reviews'),
    photos: () => goto('photos'),
    menu: () => goto('menu'),
    market: fromTile('market', store.openRoomMarket),
    trophy: () => goto('challenges'),
  };

  const houseSpot = (k: SpotId) => {
    switch (k) {
      case 'out': leftHouse(); lastTile.current = 'market'; store.openRoomMarket(); return;
      case 'reviews': case 'photos': case 'menu': case 'books': goto(k); return;
      case 'friends': setParty(true); return;
      case 'challenges': goto('challenges'); return;
      case 'maps': setMaps(true); return;
      case 'chefbook': store.openBook('levels'); return;
      case 'decor': store.openDecor(); return;
      case 'sound': store.toggleSound(); store.toast(s.soundOn ? 'Sound off' : 'Sound on'); return;
    }
  };

  return (
    <>
      <div className="rm-bd" ref={box} role="dialog" aria-modal="true" aria-labelledby="rm-h" onKeyDown={onKey} aria-hidden={nested || undefined}>
        <div className="rm-wrap">
          {!walking && <div className="rm-top">
            <button type="button" className="btn btn-soft btn-sm rm-back" onClick={back}>
              ← {tab !== 'hub' ? (house ? 'House' : 'Room') : inShop ? 'Back to the shop' : 'Back'}
            </button>
            <span className="rm-wallet" aria-label={`You have ${fmt(s.wallet)}`}>{fmt(s.wallet)}</span>
            <HomeButton className="btn btn-ghost btn-sm" />
          </div>}

          {walking && (
            <Suspense fallback={<p className="muted" role="status">Opening the front gate…</p>}>
              <HouseWalk houseId={house!.id} onSpot={houseSpot} onList={() => pickView(false)} onWalkOut={() => { leftHouse(); lastTile.current = 'walk'; store.walkOut(); }} />
            </Suspense>
          )}
          {walking ? null : tab === 'hub' ? (
            <>
              <div className="rm-title">
                {house ? (
                  <>
                    <p className="eyebrow">{house.label}</p>
                    <h2 id="rm-h" ref={heading} tabIndex={-1}>Your house</h2>
                    <button type="button" className="btn btn-soft btn-sm rm-move" onClick={() => setMoving(true)}>Move house</button>
                    {webglAvailable() && <button type="button" className="btn btn-primary btn-sm rm-move" onClick={() => pickView(true)}>Walk round your house</button>}
                  </>
                ) : (
                  <>
                    <p className="eyebrow">Staff only · come on in!</p>
                    <h2 id="rm-h" ref={heading} tabIndex={-1}>The back room</h2>
                  </>
                )}
                {inShop && <p className="rm-paused" role="note">The shop clock is paused while you’re in here.</p>}
              </div>
              <RoomScene onSpot={(k) => spots[k]()} reviews={s.profile.reviews.length} menu={s.profile.menu} />
              <nav className="rm-tiles" aria-label={house ? "Your house" : "Back room"}>
                <Tile id="reviews" tone="t-cork" title="Reviews" onClick={() => goto('reviews')}
                  sub={shop !== 'pizzeria' ? BUSINESS_BY[shop]?.name ?? '' : sum.count ? `${sum.avg.toFixed(1)} ★ · ${sum.count} ${sum.count === 1 ? 'review' : 'reviews'}` : 'See what people say'} />
                <Tile id="market" tone="t-market" title="Drive out" onClick={spots.market} sub={`To the market and town · ${fmt(s.wallet)}`} />
                <Tile id="walk" tone="t-market" title="Go for a walk" onClick={fromTile('walk', store.walkOut)} sub={walkPets.length ? `On foot, with ${walkPets.map((p) => p.name).join(' and ')}` : 'On foot, no car'} />
                <Tile id="photos" tone="t-photo" title="Photos" onClick={() => goto('photos')}
                  sub={photos === null ? 'Your photo album' : photos ? `${photos} ${photos === 1 ? 'photo' : 'photos'}` : 'No photos yet'} />
                <Tile id="menu" tone="t-chalk" title="Write a new menu" onClick={() => goto('menu')}
                  sub={s.profile.menu.length ? `${s.profile.menu.length} of your pizzas` : 'Invent your own pizza'} />
                <Tile id="books" tone="t-shelf" title="My books" onClick={() => goto('books')}
                  sub={shelf.owned.length ? `${shelf.owned.length} ${shelf.owned.length === 1 ? 'book' : 'books'} to read` : 'Get books at the library'} />
                <Tile id="challenges" tone="t-gold" title="Challenges" onClick={() => goto('challenges')} sub={BUSINESS_BY[shop]?.name ?? ''} />
                <Tile id="book" tone="t-book" title="Chef’s book" onClick={fromTile('book', () => store.openBook('levels'))} sub={`Level ${levelOf(s.profile.rep).n} · stickers`} />
                <Tile id="decor" tone="t-paint" title="Decorate" onClick={fromTile('decor', store.openDecor)} sub="Themes & toys" />
                <Tile id="friends" tone="t-friends" title="Play with friends" onClick={fromTile('friends', () => setParty(true))} sub="Cook together" />
                <Tile id="maps" tone="t-maps" title="Slice Maps" onClick={fromTile('maps', () => setMaps(true))} sub="Find anywhere in town" />
                <Tile id="sound" tone="t-sound" title={s.soundOn ? 'Sound on' : 'Sound off'} onClick={fromTile('sound', store.toggleSound)} pressed={s.soundOn} sub="Tap to switch" />
              </nav>
            </>
          ) : (
            <>
              <div className="rm-title rm-title-sub">
                <Pic className="rm-title-e" name={sub!.title} />
                <div>
                  <h2 id="rm-h" ref={heading} tabIndex={-1}>{sub!.title}</h2>
                  <p className="muted">{sub!.blurb}</p>
                </div>
              </div>
              <div className="rm-page">
                {tab === 'reviews' && <ShopReviews shop={shop} onShop={setShop} />}
                {tab === 'challenges' && <ShopChallenges shop={shop} onShop={setShop} onPizza={() => setChallenges(true)} />}
                {tab === 'photos' && <Photos />}
                {tab === 'menu' && <MenuWriter />}
                {tab === 'books' && <Bookshelf />}
              </div>
            </>
          )}
        </div>
      </div>
      {challenges && <ChallengesHub onClose={() => setChallenges(false)} />}
      {party && <Suspense fallback={null}><MultiplayerHub onClose={() => { setParty(false); setTimeout(() => box.current?.querySelector<HTMLElement>('[data-tile="friends"]')?.focus(), 0); }} /></Suspense>}
      {maps && <SliceMapsLayer onClose={() => { setMaps(false); setTimeout(() => box.current?.querySelector<HTMLElement>('[data-tile="maps"]')?.focus(), 0); }} />}
      {moving && <HousePickerDialog onClose={() => setMoving(false)} onDone={() => setMoving(false)} />}
    </>
  );
}
