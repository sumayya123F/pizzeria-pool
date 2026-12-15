// Books from Willow Lane Library: a cover (on the library's shelves and the one in your room) and the reader you
// open at home, one big page at a time.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import type { Book } from '../../game/books';
import { trapFocus } from '../checkout/ReviewDialog';
import './books.css';
import { Pic } from '../ui/Pic';

/** A book seen from the front: its colour, a big picture, the title and who wrote it. */
export function BookCover({ book, size = 'md' }: { book: Book; size?: 'sm' | 'md' }) {
  return (
    <span className={'bk-cover ' + size} style={{ ['--bk-c' as string]: book.cover }} aria-hidden="true">
      <Pic className="bk-cover-e" name={book.title} size="1.1em" />
      <span className="bk-cover-t">{book.title}</span>
      <span className="bk-cover-a">{book.author}</span>
    </span>
  );
}

/**
 * Reading a book: one page at a time with big text. Next and Back (or the arrow keys, or a swipe), "page n of N",
 * and Close (or Escape). `onFinish` runs once, when you reach the last page.
 */
export function BookReader({ book, onClose, onFinish }: { book: Book; onClose: () => void; onFinish?: () => void }) {
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const finished = useRef(false);
  const n = book.pages.length;
  const last = at === n - 1;
  const page = book.pages[at];
  const go = (i: number) => setAt(Math.max(0, Math.min(n - 1, i)));

  useEffect(() => { box.current?.querySelector<HTMLElement>('.bk-next')?.focus(); }, []);
  useEffect(() => {
    if (!last || finished.current) return;
    finished.current = true;
    onFinish?.();
  }, [last]); // eslint-disable-line react-hooks/exhaustive-deps
  // keep focus inside when the button you pressed becomes disabled (first or last page)
  useEffect(() => {
    const a = document.activeElement as HTMLButtonElement | null;
    if (a && box.current?.contains(a) && a.disabled) box.current.querySelector<HTMLElement>(last ? '.bk-back' : '.bk-next')?.focus();
  }, [at, last]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation(); // Escape closes the book, not the whole room
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); go(at + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(at - 1); }
    else if (e.key === 'Home') { e.preventDefault(); go(0); }
    else if (e.key === 'End') { e.preventDefault(); go(n - 1); }
    else trapFocus(e, onClose);
  };
  const down = (e: RPointerEvent) => { swipe.current = { x: e.clientX, y: e.clientY }; };
  const up = (e: RPointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(at + (dx < 0 ? 1 : -1));
  };

  return (
    <div className="bk-read-bd" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bk-read" role="dialog" aria-modal="true" aria-labelledby="bk-read-h" onKeyDown={onKey} ref={box} style={{ ['--bk-c' as string]: book.cover }}>
        <header className="bk-read-top">
          <Pic className="bk-read-e" name={book.title} />
          <div className="bk-read-title">
            <h3 id="bk-read-h">{book.title}</h3>
            <p>by {book.author}</p>
          </div>
          <button type="button" className="bk-btn bk-close" onClick={onClose} aria-label="Close the book">✕<span className="bk-hide-sm" aria-hidden="true"> Close</span></button>
        </header>
        <div className="bk-page" onPointerDown={down} onPointerUp={up} onPointerCancel={() => { swipe.current = null; }}>
          <div className="bk-page-in" key={at} aria-live="polite">
            <p className="bk-pic" aria-hidden="true"><Pic name={page.text} size="1.1em" /></p>
            <p className="bk-text">{page.text}</p>
            {last && <p className="bk-end">The End</p>}
          </div>
        </div>
        <footer className="bk-read-nav">
          <button type="button" className="bk-btn bk-back" onClick={() => go(at - 1)} disabled={at === 0}>← Back</button>
          <span className="bk-count" aria-label={`Page ${at + 1} of ${n}`}>Page {at + 1} of {n}</span>
          {last
            ? <button type="button" className="bk-btn go bk-next" onClick={onClose}>Close ✓</button>
            : <button type="button" className="bk-btn go bk-next" onClick={() => go(at + 1)}>Next →</button>}
        </footer>
        <div className="bk-dots" aria-hidden="true">{book.pages.map((_, i) => <i key={i} className={i === at ? 'on' : i < at ? 'bk-past' : ''} />)}</div>
      </div>
    </div>
  );
}
