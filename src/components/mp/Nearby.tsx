// Playing with friends on the same wifi with no internet: show and scan the one-time codes that connect two
// devices directly (see mp/nearby.ts). A camera scans QR codes; without one, a code can be shared (AirDrop,
// Nearby Share) and pasted.
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { encode } from 'uqr';
import { trapFocus } from '../checkout/ReviewDialog';
import { IS_APP } from '../../lib/env';
import { acceptInvite, inviteLink, makeInvite, nearbyHub, NearbyError, unpackCode, type Invite, type Joining } from '../../mp/nearby';
import { TOWN_CODE } from '../../mp/town';
import './mp.css';
import { SITE_URL } from '../../lib/site';

const WEBSITE_URL = SITE_URL;
/** Where a phone's own camera app should open an invite: this site (the app has no web address of its own). */
const inviteBase = () => (IS_APP || !/^https?:/.test(window.location.origin) ? WEBSITE_URL : window.location.origin);

const errText = (e: unknown) => (e instanceof NearbyError ? e.message : 'Something went wrong. Try again with a new code.');

/** How many devices are linked to this room right now. */
export function useNearbyCount(code: string): number {
  const hub = nearbyHub(code);
  return useSyncExternalStore(hub.subscribe, hub.count, hub.count);
}

/* ---------- QR codes ---------- */

export function QrCode({ text, label }: { text: string; label: string }) {
  const { data, size } = encode(text, { ecc: 'L', border: 2 });
  let d = '';
  data.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x} ${y}h1v1h-1z`; }));
  return (
    <svg className="nb-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}

interface Detector { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> }
type ReadFrame = (v: HTMLVideoElement) => Promise<string | null>;

/** The quickest QR reader this browser has: its own (BarcodeDetector) or the bundled one. */
async function qrReader(): Promise<ReadFrame> {
  const BD = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
  if (BD && (await BD.getSupportedFormats?.().catch((): string[] => []))?.includes('qr_code')) {
    const det = new BD({ formats: ['qr_code'] });
    return async (v) => (await det.detect(v).catch(() => []))[0]?.rawValue ?? null;
  }
  const jsQR = (await import('jsqr')).default;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  return async (v) => {
    if (!ctx || !v.videoWidth) return null;
    const scale = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
  };
}

/** Scans a QR code with the camera (or takes a pasted code). Calls onCode with what it read. */
export function QrScanner({ onCode, busy }: { onCode: (text: string) => void; busy?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [camErr, setCamErr] = useState('');
  const [paste, setPaste] = useState('');
  const cb = useRef(onCode);
  cb.current = onCode;
  const paused = useRef(false);
  paused.current = !!busy;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stop = false;
    let last = '';
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setCamErr('This device can’t use its camera here. Paste the code instead.'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      } catch {
        setCamErr('The camera isn’t available. Allow the camera for this page, or paste the code instead.');
        return;
      }
      if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
      const v = video.current!;
      v.srcObject = stream;
      await v.play().catch(() => {});
      const read = await qrReader();
      while (!stop) {
        const text = paused.current ? null : await read(v);
        if (text && text !== last) { last = text; cb.current(text); }
        await new Promise((r) => setTimeout(r, 180));
      }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  return (
    <div className="nb-scan">
      {camErr ? <p className="mp-note" role="status">{camErr}</p>
        : <div className="nb-cam"><video ref={video} muted playsInline aria-label="Camera: point it at your friend’s code" /><span className="nb-aim" aria-hidden="true" /></div>}
      <form className="nb-paste" onSubmit={(e) => { e.preventDefault(); if (paste.trim()) onCode(paste.trim()); }}>
        <label className="mp-label" htmlFor="nb-paste">No camera? Paste a code someone shared with you</label>
        <div className="nb-paste-row">
          <input id="nb-paste" className="input" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="PP1…" autoComplete="off" spellCheck={false} />
          <button type="submit" className="btn btn-soft" disabled={busy || !paste.trim()}>Use code</button>
        </div>
      </form>
    </div>
  );
}

/** Share or copy a code (AirDrop and Nearby Share work without internet). */
function ShareCode({ text, title }: { text: string; title: string }) {
  const [done, setDone] = useState('');
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title, text }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(text); setDone('Copied!'); setTimeout(() => setDone(''), 1500); } catch { setDone('Couldn’t copy'); }
  };
  return <button type="button" className="btn btn-ghost btn-sm" onClick={() => void share()}>{done || (typeof navigator !== 'undefined' && 'share' in navigator ? '📤 Share code' : '📋 Copy code')}</button>;
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector<HTMLElement>('h2')?.focus(); }, []);
  return (
    <div className="dlg-bd" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dlg nb-dlg" role="dialog" aria-modal="true" aria-labelledby="nb-h" ref={box} onKeyDown={(e: ReactKeyboardEvent<HTMLDivElement>) => trapFocus(e, onClose)}>
        <div className="dlg-h">
          <div><p className="eyebrow">📶 Same wifi, no internet needed</p><h2 id="nb-h" tabIndex={-1}>{title}</h2></div>
          <button type="button" className="btn btn-ghost" onClick={onClose}>✕ Close</button>
        </div>
        <div className="nb-body">{children}</div>
      </div>
    </div>
  );
}

/* ---------- inviting (someone already in the room) ---------- */

export function InviteNearby({ code, onClose, town = false }: { code: string; onClose: () => void; /** linking up in town, not into a kitchen room */ town?: boolean }) {
  const [inv, setInv] = useState<Invite | null>(null);
  const [step, setStep] = useState<'show' | 'scan' | 'linking' | 'done'>('show');
  const [err, setErr] = useState('');
  const [round, setRound] = useState(0);
  const count = useNearbyCount(code);

  useEffect(() => {
    let live = true;
    let made: Invite | null = null;
    setInv(null); setErr(''); setStep('show');
    makeInvite(code).then((i) => { made = i; if (live) setInv(i); else i.cancel(); }, (e) => { if (live) setErr(errText(e)); });
    return () => { live = false; made?.cancel(); };
  }, [code, round]);

  const scanned = async (text: string) => {
    if (!inv || step === 'linking') return;
    setErr(''); setStep('linking');
    try { await inv.finish(text); setStep('done'); } catch (e) { setErr(errText(e)); setStep('scan'); }
  };

  return (
    <Dialog title={town ? 'Show your code' : 'Add a friend nearby'} onClose={onClose}>
      {count > 0 && <p className="nb-count">✅ {count === 1 ? '1 device' : `${count} devices`} linked {town ? 'in town' : 'to this room'}</p>}
      {step === 'done' ? (
        <div className="nb-step">
          <p className="nb-big">{town ? '🎉 Connected! You’ll see each other in town, even with no internet.' : <>🎉 Connected! Your friend is joining room <strong>{code}</strong>.</>}</p>
          <div className="nb-acts">
            <button type="button" className="btn btn-primary" onClick={() => setRound((r) => r + 1)}>Add another friend</button>
            <button type="button" className="btn btn-soft" onClick={onClose}>Done</button>
          </div>
        </div>
      ) : step === 'show' ? (
        <div className="nb-step">
          {town
            ? <p><strong>1.</strong> Your friend connects to the same wifi, goes out in town in Slice Street, taps <strong>👥 Town</strong>, then <strong>📶 Friends nearby</strong> → <strong>📷 Scan a friend’s code</strong> and scans this.</p>
            : <p><strong>1.</strong> Your friend connects to the same wifi, opens Slice Street, taps <strong>👥 Play with friends</strong>, then <strong>📶 Join nearby</strong> and scans this. Or they can scan it with their phone’s camera.</p>}
          {inv ? <div className="nb-qr-box"><QrCode text={town ? inv.code : inviteLink(inviteBase(), inv.code)} label={town ? 'Your code for friends nearby' : `Invite to room ${code}`} /><ShareCode text={inv.code} title={town ? 'Find me in Slice Street' : `Join my Slice Street room ${code}`} /></div>
            : !err && <p className="mp-wait">Making an invite…</p>}
          <p><strong>2.</strong> A code appears on your friend’s screen. Scan it to let them in.</p>
          <button type="button" className="btn btn-primary btn-lg" disabled={!inv} onClick={() => setStep('scan')}>📷 Scan my friend’s code</button>
        </div>
      ) : (
        <div className="nb-step">
          <p>Point the camera at the code on your friend’s screen.</p>
          <QrScanner onCode={(t) => void scanned(t)} busy={step === 'linking'} />
          {step === 'linking' && <p className="mp-wait" role="status">Connecting…</p>}
          <button type="button" className="btn btn-ghost" onClick={() => setStep('show')}>← Show my invite again</button>
        </div>
      )}
      {err && <p className="mp-err" role="alert">{err}</p>}
      {err && step !== 'done' && <button type="button" className="btn btn-soft" onClick={() => setRound((r) => r + 1)}>Make a new invite</button>}
    </Dialog>
  );
}

/* ---------- joining (a friend nearby has the room) ---------- */

export function JoinNearby({ invite, onJoined, onClose, town = false }: { invite?: string; onJoined: (room: string) => void; onClose: () => void; /** linking up in town, not joining a kitchen room */ town?: boolean }) {
  const [joining, setJoining] = useState<Joining | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const cur = useRef<Joining | null>(null);
  const joined = useRef(false);
  useEffect(() => () => { if (!joined.current) cur.current?.cancel(); }, []);

  const scanned = async (text: string) => {
    if (busy) return;
    setBusy(true); setErr('');
    try {
      // a town code in a kitchen's scanner, or the other way round
      const room = unpackCode(text)?.room;
      if (room && (room === TOWN_CODE) !== town) throw new NearbyError(town ? 'That’s an invite to a kitchen room. Join it from 👥 Play with friends.' : 'That’s a code for meeting up in town. Scan it from 👥 Town → 📶 Friends nearby, out in town.');
      const j = await acceptInvite(text);
      cur.current?.cancel();
      cur.current = j;
      setJoining(j);
      j.connected.then(() => { if (cur.current === j) { joined.current = true; onJoined(j.room); } }, (e) => { if (cur.current === j) { setErr(errText(e)); setJoining(null); } });
    } catch (e) {
      setErr(errText(e));
    } finally { setBusy(false); }
  };
  const first = useRef(invite);
  useEffect(() => { if (first.current) void scanned(first.current); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Dialog title={joining ? (town ? 'Linking up with your friend' : `Joining room ${joining.room}`) : town ? 'Scan a friend’s code' : 'Join a friend nearby'} onClose={onClose}>
      {!joining ? (
        <div className="nb-step">
          <p>{town ? <>Make sure you’re on the same wifi as your friend. They tap <strong>📶 Friends nearby</strong> → <strong>Show my code</strong> in town. Point your camera at the code on their screen.</> : <>Make sure you’re on the same wifi as your friend. They tap <strong>📶 Add a friend nearby</strong> in their room. Point your camera at the code on their screen.</>}</p>
          {!first.current && <QrScanner onCode={(t) => void scanned(t)} busy={busy} />}
          {busy && <p className="mp-wait" role="status">Reading the invite…</p>}
        </div>
      ) : (
        <div className="nb-step">
          <p>Now your friend taps <strong>📷 Scan my friend’s code</strong> and scans this:</p>
          <div className="nb-qr-box"><QrCode text={joining.answer} label="Your answer code" /><ShareCode text={joining.answer} title="My Slice Street answer code" /></div>
          <p className="mp-wait" role="status">Waiting for your friend to scan it…</p>
        </div>
      )}
      {err && <p className="mp-err" role="alert">{err}</p>}
      {err && first.current && !joining && <p className="muted">Ask your friend for a new invite, then scan it with <strong>📶 Join nearby</strong>.</p>}
    </Dialog>
  );
}

/* ---------- meeting up in town with friends nearby ---------- */

/**
 * Out in town with no internet: link up with friends on the same wifi, and you see each other's cars, walk round
 * the same places and chat. One shows a code, the other scans it, then the first scans the answer.
 */
export function TownNearby({ onClose }: { onClose: () => void }) {
  // over the drive, and keys typed here don't steer the car behind
  return createPortal(<div className="nb-town" onKeyDown={(e) => e.stopPropagation()}><TownNearbySteps onClose={onClose} /></div>, document.body);
}

function TownNearbySteps({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<'' | 'show' | 'scan' | 'done'>('');
  const count = useNearbyCount(TOWN_CODE);
  if (step === 'show') return <InviteNearby town code={TOWN_CODE} onClose={onClose} />;
  if (step === 'scan') return <JoinNearby town onJoined={() => setStep('done')} onClose={onClose} />;
  return (
    <Dialog title={step === 'done' ? 'Linked up!' : 'Friends nearby'} onClose={onClose}>
      <div className="nb-step">
        {step === 'done'
          ? <p className="nb-big">🎉 You’re linked up. You’ll see each other’s cars in town, even with no internet.</p>
          : <p>No internet? Friends on the same wifi can still meet up in town. One of you shows a code and the other scans it.</p>}
        {count > 0 && <p className="nb-count">✅ {count === 1 ? '1 friend' : `${count} friends`} linked up nearby</p>}
        <div className="nb-acts">
          <button type="button" className="btn btn-primary btn-lg" onClick={() => setStep('show')}>🔳 Show my code</button>
          <button type="button" className="btn btn-soft btn-lg" onClick={() => setStep('scan')}>📷 Scan a friend’s code</button>
        </div>
        {count > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => nearbyHub(TOWN_CODE).closeAll()}>Unlink everyone</button>}
      </div>
    </Dialog>
  );
}
