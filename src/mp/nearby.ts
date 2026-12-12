// Playing with friends on the same wifi, with no internet. Browsers can't find each other on a network by
// themselves, so two devices connect directly (WebRTC, no servers at all) after swapping a short one-time
// code each way: the room's player shows an invite (a QR code), the friend scans it and shows an answer, the
// first player scans that. The codes hold only what a connection needs (the password, the security
// fingerprint and the device's network addresses), packed to about 100 characters so the QR codes are small.
// Open links are kept per room here; the room's mesh transport (transport.ts) sends over all of them.

/* ======================= codes ======================= */

export type CodeKind = 'offer' | 'answer';
export interface PeerCode { kind: CodeKind; room: string; sdp: string }

const PREFIX = 'PP1';
const ALGS = ['sha-256', 'sha-384', 'sha-512'] as const;
const ALG_BYTES = [32, 48, 64];
const SETUPS = ['actpass', 'active', 'passive'] as const;
const UUID_LOCAL = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i;
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

interface Cand { addr: string; port: number }

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64url(s: string): Uint8Array {
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function ipv6Bytes(a: string): number[] | null {
  if (!/^[0-9a-f:]+$/i.test(a) || !a.includes(':')) return null;
  const [head, tail = null] = a.split('::');
  if (a.split('::').length > 2) return null;
  const hs = head ? head.split(':') : [];
  const ts = tail === null ? [] : tail ? tail.split(':') : [];
  const fill = tail === null ? 0 : 8 - hs.length - ts.length;
  if (fill < 0 || (tail === null && hs.length !== 8)) return null;
  const groups = [...hs, ...Array(fill).fill('0'), ...ts];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  return groups.flatMap((g) => { const n = parseInt(g, 16); return [n >> 8, n & 255]; });
}
function ipv6Text(b: number[]): string {
  const g: string[] = [];
  for (let i = 0; i < 16; i += 2) g.push(((b[i] << 8) | b[i + 1]).toString(16));
  return g.join(':');
}

/** Packs the parts of a data-channel SDP that matter into a short text code. Null if it can't be read. */
export function packCode(sdp: string, kind: CodeKind, room = ''): string | null {
  const line = (k: string) => sdp.match(new RegExp(`^a=${k}:(.+?)\\s*$`, 'm'))?.[1];
  const ufrag = line('ice-ufrag');
  const pwd = line('ice-pwd');
  const fpLine = line('fingerprint');
  const setup = line('setup') as (typeof SETUPS)[number] | undefined;
  const mid = line('mid') ?? '0';
  if (!ufrag || !pwd || !fpLine || !setup) return null;
  const [algName, hex] = fpLine.split(/\s+/);
  const alg = ALGS.indexOf(algName.toLowerCase() as (typeof ALGS)[number]);
  const fp = (hex ?? '').split(':').map((h) => parseInt(h, 16));
  if (alg < 0 || fp.length !== ALG_BYTES[alg] || fp.some((n) => !(n >= 0 && n < 256))) return null;
  if (!SETUPS.includes(setup)) return null;
  const cands: Cand[] = [];
  for (const m of sdp.matchAll(/^a=candidate:\S+ (\d+) (\S+) \d+ (\S+) (\d+) typ (\S+)/gm)) {
    if (m[1] !== '1' || m[2].toLowerCase() !== 'udp') continue;
    const c = { addr: m[3], port: Number(m[4]) };
    if (!cands.some((x) => x.addr === c.addr && x.port === c.port)) cands.push(c);
  }
  if (!cands.length) return null;
  const out: number[] = [1, kind === 'offer' ? 1 : 2];
  const str = (s: string) => { const b = new TextEncoder().encode(s); if (b.length > 255) throw new Error('long'); out.push(b.length, ...b); };
  try {
    str(room); str(mid); str(ufrag); str(pwd);
    out.push(alg, ...fp, SETUPS.indexOf(setup), Math.min(cands.length, 8));
    for (const c of cands.slice(0, 8)) {
      const v4 = c.addr.match(IPV4);
      const uu = c.addr.match(UUID_LOCAL);
      const v6 = v4 || uu ? null : ipv6Bytes(c.addr);
      if (v4) out.push(4, ...v4.slice(1).map(Number));
      else if (uu) out.push(1, ...uu.slice(1).join('').match(/../g)!.map((h) => parseInt(h, 16)));
      else if (v6) out.push(6, ...v6);
      else { out.push(2); str(c.addr); }
      out.push(c.port >> 8, c.port & 255);
    }
  } catch { return null; }
  return PREFIX + b64url(Uint8Array.from(out));
}

/** Reads a code (or a link holding one) back into a full SDP the browser accepts. Null if it isn't one. */
export function unpackCode(text: string): PeerCode | null {
  const m = text.trim().match(/PP1([A-Za-z0-9_-]{20,})/);
  if (!m) return null;
  let b: Uint8Array;
  try { b = unb64url(m[1]); } catch { return null; }
  let i = 0;
  const need = (n: number) => { if (i + n > b.length) throw new Error('short'); };
  const byte = () => { need(1); return b[i++]; };
  const bytes = (n: number) => { need(n); const r = [...b.slice(i, i + n)]; i += n; return r; };
  const str = () => new TextDecoder().decode(Uint8Array.from(bytes(byte())));
  try {
    if (byte() !== 1) return null;
    const k = byte();
    if (k !== 1 && k !== 2) return null;
    const room = str(), mid = str(), ufrag = str(), pwd = str();
    const alg = byte();
    if (alg >= ALGS.length) return null;
    const fp = bytes(ALG_BYTES[alg]).map((n) => n.toString(16).toUpperCase().padStart(2, '0')).join(':');
    const setup = SETUPS[byte()];
    if (!setup) return null;
    const n = byte();
    const cands: Cand[] = [];
    for (let c = 0; c < n; c++) {
      const t = byte();
      let addr: string;
      if (t === 4) addr = bytes(4).join('.');
      else if (t === 1) { const h = bytes(16).map((x) => x.toString(16).padStart(2, '0')).join(''); addr = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}.local`; }
      else if (t === 6) addr = ipv6Text(bytes(16));
      else if (t === 2) addr = str();
      else return null;
      const [hi, lo] = bytes(2);
      cands.push({ addr, port: (hi << 8) | lo });
    }
    const safe = (s: string) => /^[\x21-\x7e]+$/.test(s);
    if (![mid, ufrag, pwd, ...cands.map((c) => c.addr)].every(safe) || !cands.length) return null;
    const sdp = [
      'v=0',
      `o=- ${Math.floor(Math.random() * 1e15)} 2 IN IP4 127.0.0.1`,
      's=-',
      't=0 0',
      `a=group:BUNDLE ${mid}`,
      'a=msid-semantic: WMS',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
      'c=IN IP4 0.0.0.0',
      ...cands.map((c, j) => `a=candidate:${j + 1} 1 udp ${2113937151 - j} ${c.addr} ${c.port} typ host`),
      `a=ice-ufrag:${ufrag}`,
      `a=ice-pwd:${pwd}`,
      `a=fingerprint:${ALGS[alg]} ${fp}`,
      `a=setup:${setup}`,
      `a=mid:${mid}`,
      'a=sctp-port:5000',
      'a=max-message-size:262144',
      '',
    ].join('\r\n');
    return { kind: k === 1 ? 'offer' : 'answer', room: safe(room) ? room : '', sdp };
  } catch {
    return null;
  }
}

/* ======================= links ======================= */

/** One open connection to another device (or this browser's other tabs), carrying text packets. */
export interface MeshLink {
  send(data: string): void;
  onData: ((data: string) => void) | null;
  onClose: (() => void) | null;
  close(): void;
}

/** The open links of one room. */
export interface LinkHub {
  links(): MeshLink[];
  /** Called for every link added from now on; returns a function that stops it. */
  onLink(cb: (l: MeshLink) => void): () => void;
  add(l: MeshLink): void;
  /** How many devices are linked right now, and a way to hear when that changes. */
  count(): number;
  subscribe(cb: () => void): () => void;
  closeAll(): void;
}

export function createLinkHub(): LinkHub {
  const links = new Set<MeshLink>();
  const linkCbs = new Set<(l: MeshLink) => void>();
  const subs = new Set<() => void>();
  const changed = () => { for (const f of subs) f(); };
  return {
    links: () => [...links],
    onLink(cb) { linkCbs.add(cb); return () => { linkCbs.delete(cb); }; },
    add(l) {
      links.add(l);
      const prev = l.onClose;
      l.onClose = () => { if (links.delete(l)) changed(); prev?.(); };
      for (const f of linkCbs) f(l);
      changed();
    },
    count: () => links.size,
    subscribe(cb) { subs.add(cb); return () => { subs.delete(cb); }; },
    closeAll() { for (const l of [...links]) l.close(); links.clear(); changed(); },
  };
}

const hubs = new Map<string, LinkHub>();
/** The nearby links of room `code`. */
export function nearbyHub(code: string): LinkHub {
  let h = hubs.get(code);
  if (!h) { h = createLinkHub(); hubs.set(code, h); }
  return h;
}

/* ======================= connecting ======================= */

/** Nearby play needs WebRTC (every current browser has it). */
export const canPlayNearby = () => typeof RTCPeerConnection !== 'undefined';

// No servers: only the devices' own addresses on this network, which is all a no-internet room needs.
const RTC_CONFIG: RTCConfiguration = { iceServers: [] };
const GATHER_MS = 4000;
const CONNECT_MS = 25_000;

function gathered(pc: RTCPeerConnection): Promise<void> {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') { resolve(); return; }
    const t = setTimeout(resolve, GATHER_MS);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); resolve(); } });
  });
}

function channelLink(pc: RTCPeerConnection, ch: RTCDataChannel): MeshLink {
  let closed = false;
  const link: MeshLink = {
    send(data) { if (!closed && ch.readyState === 'open') { try { ch.send(data); } catch { /* closing */ } } },
    onData: null,
    onClose: null,
    close() { if (closed) return; closed = true; try { ch.close(); pc.close(); } catch { /* gone */ } link.onClose?.(); },
  };
  ch.onmessage = (e) => { if (typeof e.data === 'string') link.onData?.(e.data); };
  const end = () => link.close();
  ch.onclose = end;
  pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') end(); });
  return link;
}

function opened(ch: RTCDataChannel, pc: RTCPeerConnection): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ch.readyState === 'open') { resolve(); return; }
    const t = setTimeout(() => reject(new Error('timeout')), CONNECT_MS);
    ch.addEventListener('open', () => { clearTimeout(t); resolve(); });
    pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed') { clearTimeout(t); reject(new Error('failed')); } });
  });
}

export class NearbyError extends Error {}
const WRONG_CODE = 'That isn’t the right code. Scan the code on your friend’s screen again.';

export interface Invite {
  /** the invite to show the friend */
  code: string;
  /** Takes the friend's answer and connects. Rejects with a NearbyError to show. */
  finish(answer: string): Promise<void>;
  cancel(): void;
}

/** A one-time invite into room `room` (made by someone already in it). */
export async function makeInvite(room: string): Promise<Invite> {
  const pc = new RTCPeerConnection(RTC_CONFIG);
  const ch = pc.createDataChannel('pp', { ordered: true });
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  const code = pc.localDescription && packCode(pc.localDescription.sdp, 'offer', room);
  if (!code) { pc.close(); throw new NearbyError('Couldn’t make an invite on this device. Check that wifi is on.'); }
  let done = false;
  return {
    code,
    async finish(answer) {
      const a = unpackCode(answer);
      if (!a || a.kind !== 'answer') throw new NearbyError(a?.kind === 'offer' ? 'That’s an invite, not an answer. Your friend scans your code first, then you scan theirs.' : WRONG_CODE);
      if (done) return;
      try {
        await pc.setRemoteDescription({ type: 'answer', sdp: a.sdp });
        await opened(ch, pc);
      } catch {
        throw new NearbyError('Couldn’t connect. Check you’re both on the same wifi, then try a new code.');
      }
      done = true;
      nearbyHub(room).add(channelLink(pc, ch));
    },
    cancel() { if (!done) pc.close(); },
  };
}

export interface Joining {
  room: string;
  /** the answer to show back to the friend who invited you */
  answer: string;
  /** Resolves once the friend has scanned the answer and the link is open. */
  connected: Promise<void>;
  cancel(): void;
}

/** Answers a friend's invite. Throws a NearbyError for a code that isn't an invite. */
export async function acceptInvite(invite: string): Promise<Joining> {
  const o = unpackCode(invite);
  if (!o || o.kind !== 'offer' || !o.room) throw new NearbyError(o?.kind === 'answer' ? 'That’s an answer code. Scan the invite on the screen of the friend whose room you’re joining.' : WRONG_CODE);
  const pc = new RTCPeerConnection(RTC_CONFIG);
  const channel = new Promise<RTCDataChannel>((resolve) => { pc.ondatachannel = (e) => resolve(e.channel); });
  try {
    await pc.setRemoteDescription({ type: 'offer', sdp: o.sdp });
    await pc.setLocalDescription(await pc.createAnswer());
  } catch {
    pc.close();
    throw new NearbyError(WRONG_CODE);
  }
  await gathered(pc);
  const answer = pc.localDescription && packCode(pc.localDescription.sdp, 'answer');
  if (!answer) { pc.close(); throw new NearbyError('Couldn’t answer on this device. Check that wifi is on.'); }
  let cancelled = false;
  const connected = (async () => {
    const ch = await Promise.race([channel, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), CONNECT_MS * 4))]);
    try { await opened(ch, pc); } catch { throw new NearbyError('Couldn’t connect. Check you’re both on the same wifi, then scan a new invite.'); }
    if (cancelled) { pc.close(); throw new NearbyError('Cancelled'); }
    nearbyHub(o.room).add(channelLink(pc, ch));
  })();
  connected.catch(() => { /* shown by the caller */ });
  return { room: o.room, answer, connected, cancel() { cancelled = true; pc.close(); } };
}

/** The link a phone's own camera app opens for an invite (the game then picks it up from the address). */
export function inviteLink(base: string, code: string): string {
  return `${base.replace(/\/$/, '')}/#join=${code}`;
}
/** An invite in the page address (from scanning with the phone's camera), if any. */
export function inviteFromHash(hash: string): string | null {
  const m = hash.match(/join=(PP1[A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}
