import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import GameApp from './GameApp';
import { IS_APP } from './lib/env';
import './styles/fonts';
import './styles/app.css';

/** The full game (every shop, your house, your car, the town): always in the App Store app; on the website at #play. */
const wantsGame = () => IS_APP || window.location.hash.startsWith('#play');

function Root() {
  const [game, setGame] = useState(wantsGame);
  useEffect(() => {
    const on = () => { setGame(wantsGame()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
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
