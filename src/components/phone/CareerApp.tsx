// The phone's Career app: your rank in every shop (Trainee up to Manager), what the next level opens, and
// promotion bonuses to collect.
import { useMemo, useState } from 'react';
import { BUSINESS_BY } from '../../businesses';
import { RANKS, career, promotionPay } from '../../game/career';
import { lsGet, lsSet } from '../../lib/storage';
import { fmt } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';

export const CAREER_KEY = 'pp-career';
/** The highest rank you've collected a bonus for, shop by shop. */
function loadClaimed(): Record<string, number> {
  try { const o = JSON.parse(lsGet(CAREER_KEY) ?? '{}'); return o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number')) as Record<string, number> : {}; } catch { return {}; }
}

export default function CareerApp({ onClose }: { onClose: () => void }) {
  const { s, store } = usePizzaBuilder();
  const lines = useMemo(() => career(s.profile.rep), [s.profile.rep]);
  const [claimed, setClaimed] = useState(loadClaimed);
  const [msg, setMsg] = useState('');

  const promote = (biz: string, rank: number) => {
    const from = claimed[biz] ?? 0;
    if (rank <= from) return;
    let cash = 0, rep = 0;
    for (let r = from + 1; r <= rank; r++) { const p = promotionPay(r); cash += p.cash; rep += p.rep; }
    const next = { ...claimed, [biz]: rank };
    lsSet(CAREER_KEY, JSON.stringify(next));
    setClaimed(next);
    store.earnWallet(cash);
    store.townGift({ kind: 'rep', n: rep });
    store.sfx('levelup');
    const t = `🎉 You’re ${RANKS[rank].name} at ${BUSINESS_BY[biz].name}! +${fmt(cash)} and ${rep} chef points.`;
    setMsg(t); store.say(t);
  };

  return (
    <div className="hm-app">
      <div className="hm-head">
        <span className="hm-logo td-logo cr-logo" aria-hidden="true">🏅</span>
        <h2>Career</h2>
        <button type="button" className="sm-icon-btn" onClick={onClose} aria-label="Close the phone">✕</button>
      </div>
      <div className="hm-scroll">
        <p className="hm-you">Level up a shop to climb its ladder: {RANKS.map((r) => r.emoji + ' ' + r.name).join(' → ')}.</p>
        <p className="td-msg" role="status">{msg}</p>
        <ul className="cr-list">
          {lines.map((l) => {
            const b = BUSINESS_BY[l.biz], r = RANKS[l.rank], due = l.rank > (claimed[l.biz] ?? 0);
            return (
              <li key={l.biz} className="cr-shop">
                <div className="cr-top">
                  <span className="cr-icon" aria-hidden="true">{b.icon}</span>
                  <div>
                    <h3>{b.name}</h3>
                    <p className="cr-rank"><span aria-hidden="true">{r.emoji}</span> {r.name} <span className="hm-small">· level {l.level} of {l.max}{l.title.startsWith('Level') ? '' : `, ${l.title}`}</span></p>
                  </div>
                </div>
                <div className="cr-bar" role="progressbar" aria-label={`Progress to level ${l.level + 1}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(l.frac * 100)}><span style={{ width: `${l.frac * 100}%` }} /></div>
                <ol className="cr-ladder" aria-label="Ranks">
                  {RANKS.map((x, i) => <li key={x.name} className={i <= l.rank ? 'on' : ''} title={x.name}><span aria-hidden="true">{x.emoji}</span><span className="vh">{x.name}{i <= l.rank ? ' (reached)' : ''}</span></li>)}
                </ol>
                <p className="hm-small">{l.next ? `Next level: ${l.next}` : 'Top level! You run the place.'}</p>
                {due && <button type="button" className="sm-btn sm-btn-go" onClick={() => promote(l.biz, l.rank)}>🎁 Collect your promotion bonus</button>}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
