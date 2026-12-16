// The phone's Remote app: a TV remote for the TV in the house you're in. Turn it on and off, pick a channel
// (or go up and down them), and see what's on in a little picture on your phone. Out of the house it's the TV
// guide: what every channel is showing right now.

import { useEffect, useRef, useState } from 'react';
import { BUSINESS_BY, lastBusiness } from '../../businesses';
import { CHANNELS, CHANNEL_BY, showLine, type ChannelId } from '../../game/tv';
import { townWeather } from '../../game/today';
import { nextChannel, useTvHere } from '../../state/tvRemote';
import { TV_H, TV_W, drawTv } from '../house/tvDraw';
import { Pic } from '../ui/Pic';

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** What's on now, on each channel (changes every few seconds). */
function useLines() {
  const shop = lastBusiness(), name = BUSINESS_BY[shop]?.name ?? '';
  const get = () => Object.fromEntries(CHANNELS.map((c) => [c.id, showLine(c.id, shop, Date.now(), name)])) as Record<ChannelId, string>;
  const [lines, setLines] = useState(get);
  useEffect(() => { const id = window.setInterval(() => setLines(get()), 1000); return () => window.clearInterval(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return lines;
}

/** The little picture of what's on your TV. */
function Screen({ ch, line }: { ch: ChannelId | null; line: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const info = useRef({ ch, line });
  info.current = { ch, line };
  useEffect(() => {
    const c = cv.current?.getContext('2d');
    if (!c) return;
    let raf = 0, last = '';
    const t0 = performance.now();
    const still = reduced();
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const { ch: on, line: said } = info.current;
      const fr = still ? 0 : Math.floor((now - t0) / 66);
      const key = `${fr}|${on}|${said}`;
      if (key === last) return;
      last = key;
      if (!on) { c.fillStyle = '#14101F'; c.fillRect(0, 0, TV_W, TV_H); return; }
      const ci = CHANNEL_BY[on];
      drawTv(c, on, still ? 0 : (now - t0) / 1000, { weather: townWeather().id, num: ci.num, name: ci.name, line: said });
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className={'tvr-screen' + (ch ? '' : ' off')}>
      <canvas ref={cv} width={TV_W} height={TV_H} role="img" aria-label={ch ? `On the TV: ${CHANNEL_BY[ch].name}. ${line}` : 'The TV is off'} />
      {!ch && <span className="tvr-off-text" aria-hidden="true">The TV is off</span>}
    </div>
  );
}

export default function RemoteApp({ onClose }: { onClose: () => void }) {
  const tv = useTvHere();
  const lines = useLines();
  const ch = tv?.ch ?? null;
  return (
    <div className="hm-app tvr-app">
      <div className="hm-head">
        <span className="hm-logo tvr-logo" aria-hidden="true"><Pic id="remote" size="1em" /></span>
        <h2>Remote<small className="tvr-where">{tv ? tv.where : 'TV guide · you’re not at home'}</small></h2>
        <button type="button" className="sm-icon-btn" onClick={onClose} aria-label="Close the phone">✕</button>
      </div>
      {tv ? (
        <div className="tvr-body">
          <Screen ch={ch} line={ch ? lines[ch] : ''} />
          <p className="tvr-now" aria-live="polite">
            {ch ? <><b>{CHANNEL_BY[ch].num} · {CHANNEL_BY[ch].name}</b>{lines[ch]}</> : <b>Pick a channel to turn the TV on</b>}
          </p>
          <div className="tvr-top">
            <button type="button" className={'tvr-power' + (ch ? ' on' : '')} onClick={() => tv.set(ch ? null : 'news')} aria-pressed={!!ch}>
              <Power /> {ch ? 'Turn off' : 'Turn on'}
            </button>
            <div className="tvr-updown" role="group" aria-label="Channel up and down">
              <button type="button" onClick={() => tv.set(nextChannel(CHANNELS, ch, -1))} aria-label="Channel down"><Arrow down /></button>
              <span aria-hidden="true">CH</span>
              <button type="button" onClick={() => tv.set(nextChannel(CHANNELS, ch, 1))} aria-label="Channel up"><Arrow /></button>
            </div>
          </div>
          <div className="tvr-pad" role="group" aria-label="Channels">
            {CHANNELS.map((c) => (
              <button key={c.id} type="button" aria-pressed={ch === c.id} onClick={() => tv.set(c.id)} aria-label={`${c.num}, ${c.name}`}>
                <b>{c.num}</b><span>{c.short}</span>
              </button>
            ))}
          </div>
          {tv.onSofa ? <p className="tvr-hint">You’re on the sofa. Enjoy the show!</p> : (
            <button type="button" className="tvr-watch" onClick={() => { tv.watch(); onClose(); }}>
              <Pic id="tv" size="1.3em" /> Sit on the sofa and watch
            </button>
          )}
        </div>
      ) : (
        <div className="tvr-body">
          <p className="tvr-hint">Your TV is at home. Go in and point the remote at it! Here’s what’s on right now:</p>
          <ul className="tvr-guide">
            {CHANNELS.map((c) => (
              <li key={c.id}>
                <b className="tvr-num">{c.num}</b>
                <span><strong>{c.name}</strong><small>{lines[c.id]}</small></span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const Power = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /><path d="M7 6.5a7.5 7.5 0 1 0 10 0" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>;
const Arrow = ({ down = false }: { down?: boolean }) => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" style={down ? { transform: 'rotate(180deg)' } : undefined}><path d="M5 15l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
