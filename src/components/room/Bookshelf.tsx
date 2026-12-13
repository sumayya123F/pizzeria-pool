// The bookshelf in your room: the books you got at Willow Lane Library, covers out. Tap one to read it.
import { useRef, useState } from 'react';
import { BOOK_BY, READ_BONUS, type Book } from '../../game/books';
import { SHOP_NAMES } from '../../game/drive';
import { finishBook, getShelf, saveShelf, useShelf } from '../../state/books';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { BookCover, BookReader } from '../books/Books';

export function Bookshelf() {
  const { store } = usePizzaBuilder();
  const shelf = useShelf();
  const [open, setOpen] = useState<Book | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const books = shelf.owned.map((id) => BOOK_BY[id]).filter(Boolean);

  const close = () => {
    const id = open?.id;
    setOpen(null);
    setTimeout(() => list.current?.querySelector<HTMLElement>(`[data-book="${id}"]`)?.focus(), 0);
  };
  const finish = (b: Book) => {
    const r = finishBook(getShelf(), b.id);
    if (!r.first) return;
    saveShelf(r.shelf);
    store.townGift({ kind: 'rep', n: READ_BONUS });
    store.sfx('cheer');
    store.toast(`📚 You finished “${b.title}”! +${READ_BONUS} chef points`);
  };

  if (!books.length) {
    return (
      <div className="rm-empty">
        <span style={{ fontSize: 44 }} aria-hidden="true">📚</span>
        <p><strong>Your bookshelf is empty.</strong></p>
        <p>Visit {SHOP_NAMES.Library} in town to get some books. Your library card comes with a free book!</p>
      </div>
    );
  }
  return (
    <>
      <div className="bk-case">
        <ul className="bk-shelf" ref={list} aria-label="Your books">
          {books.map((b) => {
            const done = shelf.read.includes(b.id);
            return (
              <li key={b.id}>
                <button type="button" className="bk-book" data-book={b.id} onClick={() => setOpen(b)}
                  aria-label={`Read ${b.title} by ${b.author}${done ? ' (you’ve read it)' : ''}`}>
                  {done ? <span className="bk-tag bk-was-read" aria-hidden="true">✓ Read</span> : <span className="bk-tag" aria-hidden="true">New</span>}
                  <BookCover book={b} size="sm" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="bk-sum">{books.length} {books.length === 1 ? 'book' : 'books'} · {shelf.read.length} read</p>
      <p className="bk-hint">Tap a book to read it. Read one to the end for the first time to earn {READ_BONUS} chef points. Get more at {SHOP_NAMES.Library} in town.</p>
      {open && <BookReader book={open} onClose={close} onFinish={() => finish(open)} />}
    </>
  );
}
