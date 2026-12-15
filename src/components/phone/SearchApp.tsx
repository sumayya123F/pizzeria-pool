// The phone's Search app: look things up on the town's own web. Type a name ("bakery") or go straight to an
// address ("bakery-bay.crust"). Every page is about Slice Street and made from the game's data (game/crustWeb.ts).
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { TLD, asAddr, crustPages, pageAt, searchCrust, type CrustPage } from '../../game/crustWeb';

const HOME = `slice-street${TLD}`;
const POPULAR = [HOME, `bakery-bay${TLD}`, `pizzeria-pool${TLD}`, `slice-street-school${TLD}`, `weather${TLD}`, `whats-on${TLD}`, `recipes${TLD}`, `green-basket-market${TLD}`];

type View = { k: 'home' } | { k: 'results'; q: string } | { k: 'page'; addr: string } | { k: 'missing'; addr: string };
/** What the address bar shows for a view. */
const textOf = (v: View) => (v.k === 'page' || v.k === 'missing' ? v.addr : v.k === 'results' ? v.q : '');

export default function SearchApp({ onClose, onFind }: { onClose: () => void; onFind: (name: string) => void }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(id); }, []);
  const pages = useMemo(() => crustPages(now), [now]);
  const [text, setText] = useState('');
  const [hist, setHist] = useState<View[]>([{ k: 'home' }]);
  const view = hist[hist.length - 1];
  const input = useRef<HTMLInputElement>(null);
  const scroll = useRef<HTMLDivElement>(null);

  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => { scroll.current?.scrollTo({ top: 0 }); }, [hist.length]);

  const go = (v: View) => { setHist((h) => [...h, v]); setText(textOf(v)); };
  const open = (addr: string) => go(pageAt(pages, addr) ? { k: 'page', addr } : { k: 'missing', addr });
  const back = () => {
    if (hist.length < 2) return;
    const n = hist.slice(0, -1);
    setHist(n);
    setText(textOf(n[n.length - 1]));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    if (!q) return;
    const a = asAddr(q);
    if (a) open(a);
    else go({ k: 'results', q });
  };

  const results = view.k === 'results' ? searchCrust(pages, view.q) : [];
  const page = view.k === 'page' ? pageAt(pages, view.addr) : null;
  const near = view.k === 'missing' ? searchCrust(pages, view.addr.replace(/[.\-/]/g, ' ').replace(/\bcrust\b/, '')).slice(0, 4) : [];

  return (
    <div className="hm-app se-app">
      <div className="hm-head">
        <span className="hm-logo se-logo" aria-hidden="true">🔎</span>
        <h2>Search</h2>
        <button type="button" className="sm-icon-btn" onClick={onClose} aria-label="Close the phone">✕</button>
      </div>
      <form className="se-bar" role="search" onSubmit={submit}>
        <button type="button" className="se-nav" onClick={back} disabled={hist.length < 2} aria-label="Back">‹</button>
        <input ref={input} type="search" className="se-input" value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="go" autoComplete="off" spellCheck={false}
          placeholder={`Search, or type an address like bakery-bay${TLD}`} aria-label="Search Slice Street, or type a .crust address" />
        <button type="submit" className="se-go">Go</button>
      </form>
      <div className="hm-scroll se-scroll" ref={scroll}>
        {view.k === 'home' && (
          <div className="se-home">
            <p className="se-brand" aria-hidden="true"><span>c</span><span>r</span><span>u</span><span>s</span><span>t</span></p>
            <p className="hm-small se-center">Look up anything in Slice Street: shops, places, the weather, recipes…</p>
            <h3 className="hm-sub">Popular</h3>
            <ul className="se-list">
              {POPULAR.map((a) => { const p = pageAt(pages, a); return p ? <li key={a}><Result p={p} onOpen={open} /></li> : null; })}
            </ul>
          </div>
        )}
        {view.k === 'results' && (
          <>
            <p className="hm-small">{results.length ? `${results.length} ${results.length === 1 ? 'result' : 'results'} for “${view.q}”` : `Nothing in Slice Street matches “${view.q}”.`}</p>
            <ul className="se-list">{results.slice(0, 20).map((p) => <li key={p.addr}><Result p={p} onOpen={open} /></li>)}</ul>
            {!results.length && <button type="button" className="btn btn-soft btn-sm" onClick={() => open(HOME)}>🏘️ Go to {HOME}</button>}
          </>
        )}
        {view.k === 'missing' && (
          <div className="se-missing">
            <p className="se-missing-e" aria-hidden="true">🍞</p>
            <h3>This site can’t be found</h3>
            <p className="hm-small">There’s nothing at <b>{view.addr}</b> in Slice Street.</p>
            {near.length > 0 && <><h3 className="hm-sub">Did you mean…</h3><ul className="se-list">{near.map((p) => <li key={p.addr}><Result p={p} onOpen={open} /></li>)}</ul></>}
          </div>
        )}
        {page && <Page p={page} onOpen={open} onFind={onFind} />}
      </div>
    </div>
  );
}

function Result({ p, onOpen }: { p: CrustPage; onOpen: (a: string) => void }) {
  return (
    <button type="button" className="se-res" onClick={() => onOpen(p.addr)}>
      <span className="se-res-e" style={{ background: p.colour }} aria-hidden="true">{p.emoji}</span>
      <span className="se-res-t">
        <span className="se-res-a">{p.addr}</span>
        <strong>{p.title}</strong>
        <span className="hm-small">{p.tagline}</span>
      </span>
    </button>
  );
}

function Page({ p, onOpen, onFind }: { p: CrustPage; onOpen: (a: string) => void; onFind: (name: string) => void }) {
  return (
    <article className="se-page" aria-label={p.title}>
      <header className="se-hero" style={{ background: p.colour }}>
        <span className="se-hero-e" aria-hidden="true">{p.emoji}</span>
        <div>
          <h3>{p.title}</h3>
          <p>{p.tagline}</p>
        </div>
      </header>
      {p.find && <button type="button" className="btn btn-primary btn-sm se-dir" onClick={() => onFind(p.find!)}>📍 Directions on Maps</button>}
      {p.sections.map((s, i) => (
        <section key={i} className="se-sec">
          {s.title && <h4 className="hm-sub">{s.title}</h4>}
          <ul className="se-rows">
            {s.rows.map((r, j) => {
              const inner = <><span className="se-row-e" aria-hidden="true">{r.emoji ?? "•"}</span><span><span className="se-row-t">{r.text}</span>{r.note && <span className="hm-small se-row-n">{r.note}</span>}</span>{r.link && <span className="se-row-go" aria-hidden="true">›</span>}</>;
              return <li key={j}>{r.link ? <button type="button" className="se-row se-row-link" onClick={() => onOpen(r.link!)}>{inner}</button> : <div className="se-row">{inner}</div>}</li>;
            })}
          </ul>
        </section>
      ))}
      <p className="hm-small se-center se-foot">{p.addr} · Slice Street’s own web</p>
    </article>
  );
}
