import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import GameApp from './GameApp';
import { IS_APP } from './lib/env';
import { SITE_URL } from './lib/site';
import './styles/fonts';
import './styles/app.css';

/** The full game (every shop, your house, your car, the town): always in the App Store app; on the website at /play (or #play). */
const wantsGame = () => IS_APP || window.location.hash.startsWith('#play') || /^\/play\/?$/.test(window.location.pathname);

/** What search engines and shared links show for the page you're on (the game has its own title and address). */
const PAGE = {
  site: { title: document.title, desc: document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '', path: '/' },
  game: {
    title: 'Play Slice Street – a free cosy town game: run shops, drive and play with friends',
    desc: 'Play Slice Street free in your browser: pick a shop, bake pizzas, scoop ice cream, make lattes, drive through town with traffic lights and night drives, and play with friends. No download needed.',
    path: '/play',
  },
};
function describePage(game: boolean) {
  if (IS_APP) return;
  const p = game ? PAGE.game : PAGE.site;
  document.title = p.title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', p.desc);
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', SITE_URL + p.path);
  document.querySelector('meta[property="og:url"]')?.setAttribute('content', SITE_URL + p.path);
}

function Root() {
  const [game, setGame] = useState(wantsGame);
  useEffect(() => describePage(game), [game]);
  useEffect(() => {
    const on = () => { setGame(wantsGame()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => { window.removeEventListener('hashchange', on); window.removeEventListener('popstate', on); };
  }, []);
  return game ? <GameApp /> : <App />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);

// Offline support. Only in the built site: in `npm run dev` a saved copy would hide your edits.
// The App Store app has everything built in, so it needs no offline worker.
if (import.meta.env.PROD && !IS_APP && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* offline mode unavailable */ });
    // Say so once, the first time the whole game has been saved for offline play.
    navigator.serviceWorker.ready.then(() => {
      try {
        if (localStorage.getItem('pp-offline-ready')) return;
        localStorage.setItem('pp-offline-ready', '1');
      } catch { return; }
      window.dispatchEvent(new Event('pp-offline-ready'));
    });
  });
}
