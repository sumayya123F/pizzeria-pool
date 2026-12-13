// Willow Lane Library: a shelf of short books to buy with your wallet. They go home with you, onto the
// bookshelf in your room, to read whenever you like. Your library card comes with one free book.
import { useState } from 'react';
import { BOOKS, BOOK_BY } from '../../game/books';
import { fmt } from '../../lib/svg';
import { buyBook, getShelf, saveShelf, useShelf } from '../../state/books';
import { BookCover } from '../books/Books';
import type { PlaceApi } from './Civic';
import { Card, L, Room, Says, Stage } from './kit';

const LIBRARIAN = L('#8D5A3B', '#2B2118', 3, '#6C4BB4');
const READER = L('#F2CBA8', '#B5652E', 1, '#F2C230');
const SPINES = ['#C8432B', '#3E4A8C', '#F2B705', '#2F8F46', '#6C4BB4', '#1C7A8C', '#D9762B', '#E2412F', '#5E9E3A', '#2B3A55'];

export function Library({ api }: { api: PlaceApi }) {
  const shelf = useShelf();
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: '' });
  const tell = (text: string, bad = false) => { setMsg({ text, bad }); api.say(text); };

  const buy = (id: string) => {
    const b = BOOK_BY[id];
    const now = getShelf();
    const r = buyBook(now, id, api.wallet, !now.card);
    if (!r.ok) {
      if (r.why === 'have') tell(`You already have “${b.title}”. It’s on the bookshelf in your room.`, true);
      else if (r.why === 'money') tell(`“${b.title}” costs ${fmt(b.price)}. You need ${fmt(r.need ?? b.price)} more.`, true);
      api.sfx('aww');
      return;
    }
    if (r.cost > 0 && !api.spend(r.cost, `“${b.title}”`)) { tell(`“${b.title}” costs ${fmt(b.price)}.`, true); api.sfx('aww'); return; }
    saveShelf(r.shelf);
    api.sfx(r.cost > 0 ? 'chaching' : 'pop');
    tell(r.free === 'card'
      ? `🎉 “${b.title}” is yours, free with your library card! Read it on the bookshelf in your room.`
      : `📚 “${b.title}” is yours! Read it on the bookshelf in your room.`);
  };

  return (
    <>
      <Stage label="Inside the library: tall arched windows, shelves full of books, a reading rug and the librarian at her desk"
        people={[{ look: LIBRARIAN, x: 22, size: 66, label: 'Ms Juniper' }, { look: READER, x: 74, size: 50, mood: 'happy' }]}>
        <Room wall="#F3ECF9" floor="#B98A5E" />
        {/* tall arched windows */}
        {[300, 430].map((x) => (
          <g key={x} transform={`translate(${x} 24)`}>
            <path d="M0 190V60a50 50 0 0 1 100 0v130z" fill="#6C4BB4" />
            <path d="M8 184V62a42 42 0 0 1 84 0v122z" fill="#BFE3F2" />
            <path d="M50 20v164M8 100h84" stroke="#6C4BB4" strokeWidth="5" />
          </g>
        ))}
        {/* bookcases full of spines */}
        {[20, 560].map((x0) => (
          <g key={x0} transform={`translate(${x0} 30)`}>
            <rect width="220" height="206" rx="6" fill="#7A4A22" />
            {[0, 1, 2, 3].map((row) => (
              <g key={row}>
                <rect x="8" y={8 + row * 50} width="204" height="42" fill="#5C3516" />
                {Array.from({ length: 12 }, (_, i) => {
                  const h = 30 + ((i * 7 + row * 3 + x0) % 10);
                  return <rect key={i} x={12 + i * 16.5} y={50 + row * 50 - h} width="14" height={h} rx="2" fill={SPINES[(i + row * 3 + x0) % SPINES.length]} />;
                })}
                <rect x="4" y={48 + row * 50} width="212" height="6" fill="#A8703C" />
              </g>
            ))}
          </g>
        ))}
        {/* the desk and a reading rug */}
        <rect x="80" y="190" width="200" height="46" rx="6" fill="#8B5A2B" />
        <rect x="70" y="182" width="220" height="12" rx="4" fill="#6B4320" />
        <g transform="translate(210 160)"><rect width="36" height="22" rx="3" fill="#F2B705" /><rect x="18" width="3" height="22" fill="#C8432B" /></g>
        <ellipse cx="560" cy="282" rx="150" ry="24" fill="#2F8F46" opacity=".85" />
        <ellipse cx="560" cy="282" rx="128" ry="17" fill="none" stroke="#F3ECF9" strokeWidth="3" strokeDasharray="10 8" />
        {/* a sign over the windows: an open book */}
        <g transform="translate(400 6)">
          <path d="M0 14L-34 8V-4L0 2L34 -4V8z" transform="translate(0 6)" fill="#6C4BB4" />
          <path d="M-2 18L-30 13V3L-2 8zM2 18L30 13V3L2 8z" fill="#FFFDF2" />
        </g>
      </Stage>

      {!shelf.card ? (
        <Card className="lib-card">
          <div className="pl-row"><span className="lib-card-e" aria-hidden="true">🪪</span><h2>Your library card comes with a free book</h2></div>
          <Says who="Ms Juniper">Welcome to Willow Lane Library! Here’s your library card. Pick any book you like from the shelf below, and the first one is free. You can read it at home, on the bookshelf in your room.</Says>
          <p className="pl-note">Bought books at the old bookshop? Those weren’t kept, sorry! This free book is our way of saying welcome.</p>
        </Card>
      ) : (
        <Card>
          <Says who="Ms Juniper">{shelf.owned.length >= BOOKS.length
            ? 'You’ve got every book we have! New ones come in all the time, so pop back soon.'
            : 'Hello again! Every book here is yours to keep once you’ve bought it. Read them on the bookshelf in your room.'}</Says>
          <p className="pl-note">📖 Read a book to the very end for the first time and you earn chef points.</p>
        </Card>
      )}

      <Card title="Books to take home">
        <p className={'lib-msg' + (msg.bad ? ' bad' : '')} role="status">{msg.text}</p>
        <ul className="lib-books">
          {BOOKS.map((b) => {
            const have = shelf.owned.includes(b.id);
            const free = !shelf.card || b.price === 0;
            return (
              <li key={b.id} className={'lib-book' + (have ? ' have' : '')}>
                <BookCover book={b} />
                <div>
                  <h3>{b.title}</h3>
                  <p className="lib-meta">{b.kind} · by {b.author} · {b.pages.length} pages</p>
                  <p className="lib-blurb">{b.blurb}</p>
                  <div className="lib-buy">
                    {have ? <span className="lib-have">✓ You already have it</span> : (
                      <>
                        <span className="lib-price">{free ? 'Free' : fmt(b.price)}</span>
                        <button type="button" className="pl-btn go sm" onClick={() => buy(b.id)} aria-label={`${free ? 'Take' : 'Buy'} ${b.title}${free ? ', free' : ` for ${fmt(b.price)}`}`}>
                          {b.price === 0 ? '📗 Take it' : !shelf.card ? '🪪 Take it free' : '🛒 Buy'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}
