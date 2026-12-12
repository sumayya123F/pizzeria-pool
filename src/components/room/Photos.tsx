import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { CloseIcon } from '../art';
import { trapFocus } from '../checkout/ReviewDialog';
import { getGallery, GALLERY_MAX, type Gallery, type PhotoRecord } from './gallery';

/** Object URLs for blobs, revoked when the list changes or the page closes. */
function useUrls(list: PhotoRecord[], key: 'thumb' | 'full') {
  const urls = useMemo(() => new Map(list.map((p) => [p.id, URL.createObjectURL(p[key])])), [list, key]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return urls;
}

const fileName = (p: PhotoRecord) => `${p.name.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'pizza'}.${p.full.type === 'image/png' ? 'png' : 'jpg'}`;
const dateOf = (p: PhotoRecord) => new Date(p.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** The photo album: every picture taken in Photo mode. */
export function Photos() {
  const { store } = usePizzaBuilder();
  const [g, setG] = useState<Gallery | null>(null);
  const [list, setList] = useState<PhotoRecord[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const thumbs = useUrls(list ?? [], 'thumb');
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let live = true;
    let off = () => {};
    getGallery().then((gal) => {
      if (!live) return;
      setG(gal);
      const load = () => gal.list().then((l) => { if (live) setList(l); });
      off = gal.subscribe(load);
      load();
    });
    return () => { live = false; off(); };
  }, []);

  const show = (i: number) => { opener.current = document.activeElement as HTMLElement; setOpen(i); };
  const close = () => { setOpen(null); setTimeout(() => opener.current?.focus(), 0); };

  if (!list) return <p className="rm-empty muted" role="status">Opening the album…</p>;
  return (
    <div className="rm-photos">
      <div className="ph-top">
        <p className="muted">{list.length ? `${list.length} of ${GALLERY_MAX} photos. The oldest make room for new ones.` : ''}</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={store.openPhoto}>📸 Take a photo</button>
      </div>
      {g && !g.persistent && <p className="ph-note" role="note">This browser can’t keep photos after you close the game. Download the ones you love!</p>}
      {!list.length ? (
        <div className="rm-empty">
          <div className="ph-empty-art" aria-hidden="true"><span /><span /><span /></div>
          <p><strong>No photos yet!</strong></p>
          <p className="muted">Build a pizza, then tap <strong>📸 Take a photo</strong>. Every photo you take lands in this album.</p>
        </div>
      ) : (
        <ul className="ph-grid">
          {list.map((p, i) => (
            <li key={p.id} style={{ ['--tilt' as string]: `${((i * 53) % 7) - 3}deg` }}>
              <button type="button" className="ph-thumb" onClick={() => show(i)} aria-label={`Open photo: ${p.name}, ${dateOf(p)}`}>
                <img src={thumbs.get(p.id)} alt="" loading="lazy" decoding="async" />
                <span className="ph-cap">{p.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open !== null && list[open] && g && (
        <Viewer list={list} at={open} go={setOpen} onClose={close}
          onDelete={async (id) => {
            const ok = await g.remove(id);
            if (!ok) { store.toast('Couldn’t delete that photo.'); return; }
            store.say('Photo deleted.');
            const left = list.length - 1;
            if (!left) close(); else setOpen(Math.min(open, left - 1));
          }}
          toast={(m) => store.toast(m)}
        />
      )}
    </div>
  );
}

/** One photo, big, with share / download / delete. */
function Viewer({ list, at, go, onClose, onDelete, toast }: { list: PhotoRecord[]; at: number; go: (i: number) => void; onClose: () => void; onDelete: (id: string) => void; toast: (m: string) => void }) {
  const p = list[at];
  const [url, setUrl] = useState('');
  const [confirm, setConfirm] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const u = URL.createObjectURL(p.full);
    setUrl(u);
    setConfirm(false);
    return () => URL.revokeObjectURL(u);
  }, [p]);
  useEffect(() => { box.current?.querySelector<HTMLElement>('.ph-close')?.focus(); }, []);

  const file = () => new File([p.full], fileName(p), { type: p.full.type || 'image/jpeg' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const canShare = typeof nav.share === 'function' && !!nav.canShare?.({ files: [file()] });
  const share = async () => {
    try { await navigator.share({ files: [file()], title: p.name, text: `I made “${p.name}” at Pizzeria Pool!` }); } catch { /* cancelled */ }
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName(p);
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('Photo downloaded! 📸');
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation(); // Escape closes the photo, not the whole room
    if (e.key === 'Escape' && confirm) { e.preventDefault(); setConfirm(false); return; }
    if (e.key === 'ArrowRight' && at < list.length - 1) go(at + 1);
    else if (e.key === 'ArrowLeft' && at > 0) go(at - 1);
    else trapFocus(e, onClose);
  };

  return (
    <div className="ph-view-bd" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ph-view" role="dialog" aria-modal="true" aria-label={`Photo: ${p.name}`} onKeyDown={onKey} ref={box}>
        <div className="ph-view-h">
          <div>
            <h3>{p.name}</h3>
            <p className="muted">{dateOf(p)} · photo {at + 1} of {list.length}</p>
          </div>
          <button type="button" className="icon-btn ph-close" aria-label="Close photo" onClick={onClose}><CloseIcon /></button>
        </div>
        <div className="ph-view-img">
          <button type="button" className="icon-btn ph-nav" aria-label="Previous photo" disabled={at === 0} onClick={() => go(at - 1)}>‹</button>
          {url && <img src={url} alt={`Photo of ${p.name}`} />}
          <button type="button" className="icon-btn ph-nav" aria-label="Next photo" disabled={at === list.length - 1} onClick={() => go(at + 1)}>›</button>
        </div>
        {confirm ? (
          <div className="ph-acts ph-confirm" role="group" aria-label="Delete this photo?">
            <p><strong>Delete this photo?</strong> It can’t come back.</p>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirm(false)} autoFocus>Keep it</button>
            <button type="button" className="btn btn-sm rm-danger" onClick={() => onDelete(p.id)}>🗑️ Delete</button>
          </div>
        ) : (
          <div className="ph-acts">
            {canShare && <button type="button" className="btn btn-primary btn-sm" onClick={share}>Share</button>}
            <button type="button" className={'btn btn-sm ' + (canShare ? 'btn-soft' : 'btn-primary')} onClick={download}>⬇️ Download</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirm(true)}>🗑️ Delete</button>
          </div>
        )}
      </div>
    </div>
  );
}
