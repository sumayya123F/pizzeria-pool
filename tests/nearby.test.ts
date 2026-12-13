import { describe, expect, it } from 'vitest';
import { createLinkHub, inviteFromHash, inviteLink, packCode, unpackCode, type LinkHub, type MeshLink } from '../src/mp/nearby';
import { createMeshTransport, type Transport } from '../src/mp/transport';
import type { Player, WireMsg } from '../src/mp/protocol';
import type { Look } from '../src/game/shop';

const CHROME_MDNS = [
  'v=0', 'o=- 5507226301505681737 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=extmap-allow-mixed', 'a=msid-semantic: WMS',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
  'a=candidate:2107625936 1 udp 2113937151 6a48b9a2-5852-46b0-8c04-31af27f9a1c4.local 33567 typ host generation 0 network-cost 999',
  'a=candidate:2107625937 1 tcp 1518280447 6a48b9a2-5852-46b0-8c04-31af27f9a1c4.local 9 typ host tcptype active generation 0',
  'a=ice-ufrag:k/mh', 'a=ice-pwd:F45OMlvr2Bt3wlGp3QwYOp0f', 'a=ice-options:trickle',
  'a=fingerprint:sha-256 2E:BE:1C:70:3B:12:22:C6:5A:32:C3:97:5E:C0:F8:F3:CF:BB:9B:2C:A3:7E:7D:A0:58:5D:04:0D:21:E0:D2:29',
  'a=setup:actpass', 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', '',
].join('\r\n');

const FIREFOX_V4_V6 = [
  'v=0', 'o=mozilla...THIS_IS_SDPARTA-99.0 1 0 IN IP4 0.0.0.0', 's=-', 't=0 0',
  'a=fingerprint:sha-256 BB:E5:80:2D:C9:B6:C2:F5:FA:24:24:F4:BE:69:2C:82:2A:D8:77:5B:85:96:20:BC:12:46:91:8D:E7:91:C9:6F',
  'a=group:BUNDLE 0', 'm=application 54321 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 192.168.1.23',
  'a=candidate:0 1 UDP 2122252543 192.168.1.23 54321 typ host',
  'a=candidate:1 1 UDP 2122187007 fe80::1c2b:3aff:fe00:12 54322 typ host',
  'a=candidate:2 1 TCP 2105524479 192.168.1.23 9 typ host tcptype active',
  'a=ice-pwd:3d2e5f6a7b8c9d0e1f2a3b4c5d6e7f80', 'a=ice-ufrag:a1b2c3d4', 'a=mid:0', 'a=setup:active', 'a=sctp-port:5000', '',
].join('\r\n');

describe('nearby codes', () => {
  it('packs a Chrome offer small and reads it back', () => {
    const code = packCode(CHROME_MDNS, 'offer', 'BXQK')!;
    expect(code.startsWith('PP1')).toBe(true);
    expect(code.length).toBeLessThan(130);
    const back = unpackCode(code)!;
    expect(back.kind).toBe('offer');
    expect(back.room).toBe('BXQK');
    expect(back.sdp).toContain('a=ice-ufrag:k/mh\r\n');
    expect(back.sdp).toContain('a=ice-pwd:F45OMlvr2Bt3wlGp3QwYOp0f\r\n');
    expect(back.sdp).toContain('a=fingerprint:sha-256 2E:BE:1C:70:3B:12:22:C6:5A:32:C3:97:5E:C0:F8:F3:CF:BB:9B:2C:A3:7E:7D:A0:58:5D:04:0D:21:E0:D2:29\r\n');
    expect(back.sdp).toContain(' 6a48b9a2-5852-46b0-8c04-31af27f9a1c4.local 33567 typ host');
    expect(back.sdp).not.toContain('tcp'); // only UDP candidates are kept
    expect(back.sdp).toContain('a=setup:actpass');
  });

  it('keeps IPv4 and IPv6 addresses (Firefox style) in an answer', () => {
    const back = unpackCode(packCode(FIREFOX_V4_V6, 'answer')!)!;
    expect(back.kind).toBe('answer');
    expect(back.room).toBe('');
    expect(back.sdp).toContain(' 192.168.1.23 54321 typ host');
    expect(back.sdp).toContain(' fe80:0:0:0:1c2b:3aff:fe00:12 54322 typ host');
    expect(back.sdp).toContain('a=setup:active');
    expect(back.sdp).toContain('a=ice-ufrag:a1b2c3d4');
  });

  it('finds a code inside a link, and refuses things that aren’t codes', () => {
    const code = packCode(CHROME_MDNS, 'offer', 'BXQK')!;
    const link = inviteLink('https://example.com/', code);
    expect(link).toBe(`https://example.com/#join=${code}`);
    expect(inviteFromHash(new URL(link).hash)).toBe(code);
    expect(unpackCode(link)?.room).toBe('BXQK');
    expect(unpackCode('hello')).toBeNull();
    expect(unpackCode('PP1' + 'A'.repeat(40))).toBeNull();
    expect(unpackCode(code.slice(0, 40))).toBeNull();
    expect(packCode('v=0\r\n', 'offer')).toBeNull();
  });
});

/* ---------- the mesh over fake links ---------- */

function pair(): [MeshLink, MeshLink] {
  const mk = (): MeshLink & { other?: MeshLink; dead: boolean } => {
    const l: MeshLink & { other?: MeshLink; dead: boolean } = {
      dead: false,
      send(d) { const o = l.other as typeof l | undefined; if (!l.dead && o && !o.dead) setTimeout(() => { if (!o.dead) o.onData?.(d); }, 1); },
      onData: null,
      onClose: null,
      close() { if (l.dead) return; l.dead = true; l.onClose?.(); (l.other as MeshLink | undefined)?.close(); },
    };
    return l;
  };
  const a = mk(), b = mk();
  a.other = b; b.other = a;
  return [a, b];
}
function connect(x: LinkHub, y: LinkHub) { const [a, b] = pair(); x.add(a); y.add(b); return a; }

const LOOK: Look = { skin: '#F5D0B0', hair: '#2B2118', hairStyle: 1, shirt: '#3B6FB6' };
const player = (id: string, at: number, role: Player['role'] = 'chef'): Player => ({ id, name: id.toUpperCase(), role, look: LOOK, joinedAt: at });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const OPTS = { tabs: false, heartbeatMs: 20, timeoutMs: 90, settleMs: 30 } as const;

function node(hub: LinkHub, p: Player) {
  const t: Transport = createMeshTransport('MESH', { ...OPTS, hub });
  const got: { from: string; msg: WireMsg }[] = [];
  let roster: string[] = [];
  t.onMessage((msg, from) => got.push({ from, msg }));
  t.onRoster((r) => { roster = r.map((x) => x.id).sort(); });
  return { t, got, roster: () => roster, join: () => t.join(p) };
}

describe('mesh transport', () => {
  it('passes messages and players along a chain of devices', async () => {
    const [ha, hb, hc] = [createLinkHub(), createLinkHub(), createLinkHub()];
    connect(ha, hb);
    const bc = connect(hb, hc);
    const a = node(ha, player('a', 1)), b = node(hb, player('b', 2)), c = node(hc, player('c', 3, 'customer'));
    await Promise.all([a.join(), b.join(), c.join()]);
    await wait(80);
    expect(a.roster()).toEqual(['a', 'b', 'c']);
    expect(c.roster()).toEqual(['a', 'b', 'c']);

    c.t.send({ k: 'say', text: 'hi from c' } as WireMsg);
    a.t.send({ k: 'say', text: 'hi from a' } as WireMsg);
    await wait(30);
    expect(a.got.map((x) => x.from)).toEqual(['c']);
    expect(c.got.map((x) => x.from)).toEqual(['a']);
    expect(b.got.map((x) => x.from).sort()).toEqual(['a', 'c']);

    // c's link drops: everyone else stops listing c after the timeout
    bc.close();
    await wait(200);
    expect(a.roster()).toEqual(['a', 'b']);
    [a, b, c].forEach((x) => x.t.leave());
  });

  it('delivers each message once when the links make a loop', async () => {
    const [ha, hb, hc] = [createLinkHub(), createLinkHub(), createLinkHub()];
    connect(ha, hb); connect(hb, hc); connect(hc, ha);
    const a = node(ha, player('a', 1)), b = node(hb, player('b', 2)), c = node(hc, player('c', 3));
    await Promise.all([a.join(), b.join(), c.join()]);
    await wait(60);
    for (let i = 0; i < 5; i++) a.t.send({ k: 'say', text: 'n' + i } as WireMsg);
    await wait(40);
    expect(b.got).toHaveLength(5);
    expect(c.got).toHaveLength(5);
    expect(a.got).toHaveLength(0);
    // and a player that leaves is gone at once
    c.t.leave();
    await wait(20);
    expect(a.roster()).toEqual(['a', 'b']);
    [a, b].forEach((x) => x.t.leave());
  });

  it('links made after joining are used straight away', async () => {
    const [ha, hb] = [createLinkHub(), createLinkHub()];
    const a = node(ha, player('a', 1)), b = node(hb, player('b', 2, 'customer'));
    await Promise.all([a.join(), b.join()]);
    expect(a.roster()).toEqual(['a']);
    connect(ha, hb); // the friend scanned the code
    await wait(30);
    expect(a.roster()).toEqual(['a', 'b']);
    expect(b.roster()).toEqual(['a', 'b']);
    [a, b].forEach((x) => x.t.leave());
  });
});

/* ---------- the town with no internet: friends linked nearby still see each other ---------- */

describe('the town over nearby links', () => {
  // the online server can't be reached
  const offline = (): Transport => {
    let st: ((s: 'offline') => void) | null = null;
    return {
      join: async () => { st?.('offline'); },
      send() {}, onMessage() { return () => {}; }, onRoster() { return () => {}; },
      onStatus(cb: (s: string) => void) { st = cb as typeof st; return () => {}; },
      leave() {},
    } as unknown as Transport;
  };

  it('shows the cars of friends linked nearby when there is no internet', async () => {
    const { createMultiTransport } = await import('../src/mp/transport');
    const { createTown, TOWN_CODE, TOWN_MAX } = await import('../src/mp/town');
    const [ha, hb] = [createLinkHub(), createLinkHub()];
    connect(ha, hb);
    const mk = (hub: LinkHub, id: string, at: number) => createTown({
      transport: () => createMultiTransport([offline(), createMeshTransport(TOWN_CODE, { ...OPTS, hub, maxPlayers: TOWN_MAX })]),
      me: () => ({ ...player(id, at, 'customer'), name: id === 'ana' ? 'Ana' : 'Leo' }),
      linger: 0,
    });
    const ana = mk(ha, 'ana', 1), leo = mk(hb, 'leo', 2);
    const offA = ana.hold(), offL = leo.hold();
    await wait(80);
    expect(ana.status()).toBe('online');
    ana.report({ x: 120, y: 340, a: 0, v: 0, look: { model: 'bean', color: '#E0302B', roof: false } });
    await wait(60);
    expect(leo.cars()).toEqual([expect.objectContaining({ id: 'ana', name: 'Ana', model: 'bean' })]);
    expect(leo.say('Hi Ana!')).toBe(true);
    await wait(30);
    expect(ana.chat().map((l) => l.text)).toContain('Hi Ana!');
    offA(); offL();
    await wait(20);
  });

  it('lets more than a kitchen room’s players into the town', async () => {
    const hubs = Array.from({ length: 8 }, () => createLinkHub());
    for (let i = 1; i < hubs.length; i++) connect(hubs[0], hubs[i]);
    const nodes = hubs.map((h, i) => { const t = createMeshTransport('MESH', { ...OPTS, hub: h, maxPlayers: 200 }); let st = ''; t.onStatus((s) => { st = s; }); return { t, st: () => st, join: () => t.join(player('p' + i, i, 'customer')) }; });
    for (const n of nodes) { await n.join(); await wait(5); }
    await wait(60);
    expect(nodes.every((n) => n.st() === 'online')).toBe(true);
    nodes.forEach((n) => n.t.leave());
  });
});
