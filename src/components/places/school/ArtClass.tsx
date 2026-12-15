// 🎨 Art class: a drawing board with paints, brushes, stickers and a background fill. Hand it in and Ms Rivera
// gives it stars; your pictures hang in your gallery (on this device), and you can pick your best one ever.

import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { ART_PROMPTS, GALLERY_MAX, artMarks, artPay } from '../../../game/classGames';
import { dropArt, finishGame, hangArt, setBestArt, useGallery } from '../../../state/classGames';
import { fmt } from '../../../lib/svg';
import type { PlaceApi } from '../Civic';
import { Card, Says } from '../kit';

const W = 640, H = 440;
const PAINTS = ['#1E1E24', '#E8304A', '#F28C1E', '#F2C230', '#5AAE5E', '#2F8F46', '#3BA7C9', '#3B6FB6', '#7D3F98', '#D94F9C', '#8B5A2B', '#F2CBA8'];
const SIZES = [{ px: 5, name: 'Thin' }, { px: 12, name: 'Medium' }, { px: 26, name: 'Thick' }];
const STICKERS = ['⭐', '❤️', '🌸', '🍕', '☀️', '🦋', '🌈', '🐱'];
type Tool = 'brush' | 'eraser' | 'fill' | 'sticker';

export function ArtClass({ api, onBack, teacher = 'Mr Okafor' }: { api: PlaceApi; onBack: () => void; teacher?: string }) {
  const gallery = useGallery();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [prompt, setPrompt] = useState(() => ART_PROMPTS[Math.floor(Math.random() * ART_PROMPTS.length)]);
  const [paint, setPaint] = useState(PAINTS[1]);
  const [size, setSize] = useState(SIZES[1].px);
  const [tool, setTool] = useState<Tool>('brush');
  const [sticker, setSticker] = useState(STICKERS[0]);
  const [marks, setMarks] = useState<{ stars: number; says: string; pay: number } | null>(null);
  const used = useRef(new Set<string>());
  const strokes = useRef(0);
  const undo = useRef<ImageData[]>([]);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [, redraw] = useState(0);

  const ctx = () => canvas.current?.getContext('2d') ?? null;
  const blank = () => {
    const c = ctx();
    if (!c) return;
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, W, H);
    used.current = new Set(); strokes.current = 0; undo.current = [];
    redraw((n) => n + 1);
  };
  useEffect(blank, []);

  const snap = () => {
    const c = ctx();
    if (!c) return;
    undo.current = [...undo.current.slice(-14), c.getImageData(0, 0, W, H)];
    redraw((n) => n + 1);
  };
  const at = (e: RPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const line = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const c = ctx();
    if (!c) return;
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = tool === 'eraser' ? '#FFFFFF' : paint;
    c.lineWidth = tool === 'eraser' ? size * 1.6 : size;
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x + 0.01, b.y); c.stroke();
  };

  const down = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (marks) return;
    e.preventDefault();
    const p = at(e), c = ctx();
    if (!c) return;
    snap();
    if (tool === 'fill') {
      // paint the background: behind everything you've drawn
      c.globalCompositeOperation = 'destination-over';
      c.fillStyle = paint;
      // the white paper is in the way, so lift it first: anything pure white becomes see-through
      const img = c.getImageData(0, 0, W, H), d = img.data;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250) d[i + 3] = 0;
      c.putImageData(img, 0, 0);
      c.fillRect(0, 0, W, H);
      c.globalCompositeOperation = 'source-over';
      used.current.add(paint); strokes.current++;
      api.sfx('pour');
      return;
    }
    if (tool === 'sticker') {
      c.globalCompositeOperation = 'source-over';
      c.font = `${size * 3 + 20}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(sticker, p.x, p.y);
      strokes.current++; used.current.add('sticker:' + sticker);
      api.sfx('pop');
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    last.current = p;
    line(p, p);
    if (tool === 'brush') used.current.add(paint);
    strokes.current++;
  };
  const move = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return;
    const p = at(e);
    line(last.current, p);
    last.current = p;
  };
  const up = () => { last.current = null; };

  const back = () => {
    const c = ctx(), u = undo.current.pop();
    if (c && u) { c.putImageData(u, 0, 0); redraw((n) => n + 1); }
  };

  const handIn = () => {
    const c = ctx(), el = canvas.current;
    if (!c || !el) return;
    // how much of the page has something on it
    const d = c.getImageData(0, 0, W, H).data;
    let ink = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 37) { n++; if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) ink++; }
    const colours = [...used.current].filter((u) => !u.startsWith('sticker:')).length + Math.min(2, [...used.current].filter((u) => u.startsWith('sticker:')).length);
    const m = artMarks({ colours, cover: ink / n, strokes: strokes.current });
    const pay = artPay(m.stars);
    // a smaller copy for the gallery
    const small = document.createElement('canvas');
    small.width = 320; small.height = 220;
    small.getContext('2d')!.drawImage(el, 0, 0, 320, 220);
    hangArt({ prompt: prompt.text, emoji: prompt.emoji, stars: m.stars, img: small.toDataURL('image/jpeg', 0.78) });
    finishGame('art', m.stars);
    api.earn(pay);
    api.sfx(m.stars === 3 ? 'fanfare' : 'chaching');
    api.say(`${'Star '.repeat(m.stars)}You earned ${fmt(pay)}.`);
    setMarks({ ...m, pay });
  };
  const again = () => {
    setMarks(null);
    setPrompt(ART_PROMPTS[(ART_PROMPTS.indexOf(prompt) + 1 + Math.floor(Math.random() * (ART_PROMPTS.length - 1))) % ART_PROMPTS.length]);
    blank();
  };

  return (
    <>
      <Card title="🎨 Art class" className="cg-card">
        <Says who={teacher}>Today’s picture: <b>{prompt.emoji} {prompt.text}</b>. Use lots of colours and fill the page!</Says>
        <div className="ar-tools" role="toolbar" aria-label="Paints and brushes">
          <div className="ar-paints" role="radiogroup" aria-label="Paint colour">
            {PAINTS.map((p) => <button key={p} type="button" role="radio" aria-checked={paint === p && tool !== 'eraser' && tool !== 'sticker'} aria-label={`Paint ${p}`} className={'ar-paint' + (paint === p && tool !== 'eraser' && tool !== 'sticker' ? ' on' : '')} style={{ background: p }} onClick={() => { setPaint(p); if (tool === 'eraser' || tool === 'sticker') setTool('brush'); }} />)}
          </div>
          <div className="ar-row">
            {SIZES.map((s) => <button key={s.px} type="button" className={'ar-btn' + (size === s.px ? ' on' : '')} aria-pressed={size === s.px} onClick={() => setSize(s.px)}><span className="ar-dot" style={{ width: s.px * 0.8 + 4, height: s.px * 0.8 + 4 }} /> {s.name}</button>)}
          </div>
          <div className="ar-row">
            <button type="button" className={'ar-btn' + (tool === 'brush' ? ' on' : '')} aria-pressed={tool === 'brush'} onClick={() => setTool('brush')}>🖌️ Brush</button>
            <button type="button" className={'ar-btn' + (tool === 'fill' ? ' on' : '')} aria-pressed={tool === 'fill'} onClick={() => setTool('fill')}>🪣 Background</button>
            <button type="button" className={'ar-btn' + (tool === 'eraser' ? ' on' : '')} aria-pressed={tool === 'eraser'} onClick={() => setTool('eraser')}>🧽 Rubber</button>
            <button type="button" className={'ar-btn' + (tool === 'sticker' ? ' on' : '')} aria-pressed={tool === 'sticker'} onClick={() => setTool('sticker')}>{sticker} Stickers</button>
            <button type="button" className="ar-btn" onClick={back} disabled={!undo.current.length}>↩️ Undo</button>
            <button type="button" className="ar-btn" onClick={() => { snap(); blank(); }}>🗑️ New page</button>
          </div>
          {tool === 'sticker' && (
            <div className="ar-row" role="radiogroup" aria-label="Sticker">
              {STICKERS.map((s) => <button key={s} type="button" role="radio" aria-checked={sticker === s} className={'ar-btn ar-st' + (sticker === s ? ' on' : '')} onClick={() => setSticker(s)}>{s}</button>)}
            </div>
          )}
        </div>
        <canvas ref={canvas} className={'ar-canvas ar-t-' + tool} width={W} height={H} aria-label={`Your drawing: ${prompt.text}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} />
        {marks ? (
          <div className="ar-marks" role="status">
            <p className="ar-stars" aria-label={`${marks.stars} stars out of 3`}>{'⭐'.repeat(marks.stars)}{'☆'.repeat(3 - marks.stars)}</p>
            <Says who={teacher}>{marks.says}</Says>
            <p className="sc-msg">It’s hanging in your gallery. You earned {fmt(marks.pay)} pocket money.</p>
            <div className="pl-row">
              <button type="button" className="pl-btn go" onClick={again}>🎨 Draw another</button>
              <button type="button" className="pl-btn" onClick={onBack}>Other games</button>
            </div>
          </div>
        ) : (
          <div className="pl-row">
            <button type="button" className="pl-btn go" onClick={handIn} disabled={strokes.current === 0}>🙋 Hand it in</button>
            <button type="button" className="pl-btn" onClick={again}>🔀 A different picture</button>
            <button type="button" className="pl-btn" onClick={onBack}>Other games</button>
          </div>
        )}
      </Card>

      <Card title={`🖼️ Your gallery (${gallery.length}/${GALLERY_MAX})`} className="ar-gallery">
        {gallery.length === 0 ? <p className="pl-note">Hand in a picture and it hangs here.</p> : (
          <ul>
            {gallery.map((a) => (
              <li key={a.id} className={a.fav ? 'fav' : ''}>
                <img src={a.img} alt={`${a.prompt}: your drawing`} />
                <p><span aria-hidden="true">{a.emoji}</span> {a.prompt}</p>
                <p aria-label={`${a.stars} stars`}>{'⭐'.repeat(a.stars)}{a.fav && <b> · My best ever!</b>}</p>
                <div className="ar-row">
                  <button type="button" className="ar-btn" aria-pressed={!!a.fav} onClick={() => setBestArt(a.id)}>{a.fav ? '🏆 Best ever' : '🏆 Make it my best'}</button>
                  <button type="button" className="ar-btn" aria-label={`Take down ${a.prompt}`} onClick={() => dropArt(a.id)}>🗑️</button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="pl-note">When the gallery’s full, the oldest picture comes down to make room (never your best one).</p>
      </Card>
    </>
  );
}
