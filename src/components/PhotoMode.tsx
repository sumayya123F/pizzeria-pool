import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { genName } from '../lib/combos';
import { usePizzaBuilder } from '../state/usePizzaBuilder';
import { CloseIcon } from './art';
import { trapFocus } from './checkout/ReviewDialog';
import { PizzaLayers } from './kitchen/BakedPizza';
import { keepPhoto } from './room/gallery';
import './photo.css';

type Frame = 'polaroid' | 'chalk' | 'party';
const FRAMES: { id: Frame; label: string }[] = [
  { id: 'polaroid', label: 'Instant photo' },
  { id: 'chalk', label: 'Chalkboard' },
  { id: 'party', label: 'Party' },
];

/** Renders an SVG element to a PNG blob (2× for crisp sharing). */
async function svgToPng(svg: SVGSVGElement, w: number, h: number): Promise<Blob | null> {
  const xml = new XMLSerializer().serializeToString(svg).replace(/^<svg([^>]*)>/, (m) => `${m}<style>.ev{fill-rule:evenodd}</style>`);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((ok, bad) => { img.onload = () => ok(); img.onerror = () => bad(new Error('image')); img.src = url; });
    const c = document.createElement('canvas');
    c.width = w * 2;
    c.height = h * 2;
    const g = c.getContext('2d');
    if (!g) return null;
    g.scale(2, 2);
    g.drawImage(img, 0, 0, w, h);
    return await new Promise((ok) => c.toBlob(ok, 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Photo mode: frame your pizza and save or share the picture. */
export function PhotoMode() {
  const { s, store } = usePizzaBuilder();
  const [frame, setFrame] = useState<Frame>('polaroid');
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(false);
  const ref = useRef<SVGSVGElement>(null);
  if (!s.photoOpen) return null;
  const pz = s.pizza;
  const name = pz.nameEdited && pz.name.trim() ? pz.name : genName(pz.pieces);
  const date = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const heat = s.shop?.bake?.heat ?? null;
  const cuts = s.shop?.cuts ?? [];
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, store.closePhoto);
  const onBackdrop = (e: MouseEvent) => { if (e.target === e.currentTarget) store.closePhoto(); };

  const snap = async (share: boolean) => {
    if (!ref.current || busy) return;
    setBusy(true);
    setFlash(true);
    setTimeout(() => setFlash(false), 350);
    store.photoTaken();
    try {
      const blob = await svgToPng(ref.current, 600, 720);
      if (!blob) throw new Error('no blob');
      void keepPhoto(blob, name, (m) => store.toast(m)); // into the photo album in the back room
      const file = new File([blob], `${name.replace(/[^\w]+/g, '-').toLowerCase()}.png`, { type: 'image/png' });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (share && nav.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: name, text: `I made “${name}” at Pizzeria Pool!` }).catch(() => {});
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        store.toast('Photo saved! 📸 It’s in the Room’s photo album too.');
      }
    } catch {
      store.toast('Couldn’t save the photo in this browser.');
    } finally {
      setBusy(false);
    }
  };

  const bg = frame === 'chalk' ? '#2F3B33' : frame === 'party' ? '#FFE29A' : '#FFFDF7';
  const ink = frame === 'chalk' ? '#F3EEDD' : '#2B2118';
  return (
    <div className="dlg-bd" onClick={onBackdrop}>
      <div className="dlg dlg-photo" role="dialog" aria-modal="true" aria-labelledby="photo-h" onKeyDown={onKey}>
        <div className="dlg-h">
          <h2 id="photo-h">📸 Photo mode</h2>
          <button type="button" className="icon-btn" aria-label="Close photo mode" onClick={store.closePhoto}><CloseIcon /></button>
        </div>
        <div className="photo-body">
          <div className={'photo-stage' + (flash ? ' flash' : '')}>
            <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 720" width="600" height="720" role="img" aria-label={`Photo of ${name}`}>
              <rect width="600" height="720" fill={bg} />
              {frame === 'polaroid' && <><rect x="30" y="30" width="540" height="540" fill="#8B5A2B" /><rect x="30" y="30" width="540" height="540" fill="url(#wood)" opacity=".5" /></>}
              {frame === 'chalk' && <><rect x="12" y="12" width="576" height="696" fill="none" stroke="#A0652A" strokeWidth="24" rx="10" /><path d="M60 600q240 30 480 0" stroke="#F3EEDD" strokeWidth="3" fill="none" opacity=".6" /></>}
              {frame === 'party' && Array.from({ length: 40 }, (_, i) => <rect key={i} x={(i * 151) % 600} y={(i * 97) % 720} width="12" height="7" rx="2" fill={['#E63B2E', '#2F8F46', '#3B6FB6', '#E0508A', '#F08A24'][i % 5]} transform={`rotate(${(i * 37) % 180} ${(i * 151) % 600} ${(i * 97) % 720})`} />)}
              <defs>
                <pattern id="wood" width="40" height="540" patternUnits="userSpaceOnUse"><path d="M0 0h20v540H0z" fill="#9C6634" /></pattern>
              </defs>
              <g transform="translate(300 300)">
                <circle r="250" fill={frame === 'chalk' ? '#3C4A40' : 'rgba(0,0,0,.08)'} />
                <g transform="scale(2.4)"><PizzaLayers pizza={pz} heat={heat} cuts={cuts} /></g>
              </g>
              <text x="300" y="636" textAnchor="middle" fontFamily="Fredoka, 'Trebuchet MS', sans-serif" fontWeight="700" fontSize="38" fill={ink}>{name.length > 28 ? name.slice(0, 27) + '…' : name}</text>
              <text x="300" y="684" textAnchor="middle" fontFamily="Nunito, Arial, sans-serif" fontWeight="700" fontSize="20" fill={frame === 'chalk' ? '#CFE3C9' : '#6A5341'}>Pizzeria Pool · {date}</text>
            </svg>
          </div>
          <div className="photo-side">
            <p className="tray-h">Frame</p>
            <div className="photo-frames" role="radiogroup" aria-label="Frame">
              {FRAMES.map((f) => (
                <button key={f.id} type="button" role="radio" aria-checked={frame === f.id} className={'chip' + (frame === f.id ? ' on' : '')} onClick={() => setFrame(f.id)}>{f.label}</button>
              ))}
            </div>
            <button type="button" className="btn btn-primary btn-lg" onClick={() => snap(false)} disabled={busy}>📸 Save photo</button>
            {'share' in navigator && <button type="button" className="btn btn-soft btn-lg" onClick={() => snap(true)} disabled={busy}>Share photo</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
