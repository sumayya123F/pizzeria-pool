// Chef Challenges with friends: one room, the same challenge for everyone (same quiz, road or basket), then
// the standings. Works online with the room code, between tabs, and on the same wifi with no internet.
// No one runs the game: the leader (whoever came first) only picks the next challenge, every player sends
// their own result, and every device works out the same standings from them.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Customer } from '../components/shop/Customer';
import { InviteNearby, JoinNearby, useNearbyCount } from '../components/mp/Nearby';
import { myId } from '../components/mp/Multiplayer';
import { myLook } from '../components/mp/LookPicker';
import { canPlayNearby, nearbyHub } from '../mp/nearby';
import type { CxMsg, Player, TransportStatus } from '../mp/protocol';
import { electHost, joinOrder, makeRoomCode, normalizeRoomCode, uniqueNames } from '../mp/room';
import { createRoomTransport, type LinkStatus, type Transport } from '../mp/transport';
import { GAMES, type PartyResult } from './Challenges';
import { CHALLENGE_IDS, partyResults, PLAYER_ID, type ChallengeId, type PartyEntry, type Standing } from './logic';
import { Chef, Standings, Verdict } from './ui';
import { Pic } from '../components/ui/Pic';

const PREFIX = 'C-';
const RESEND_MS = 3000;

interface Round { r: number; game: ChallengeId; seed: number; who: string[] }

function useParty(code: string | null, name: string) {
  const [roster, setRoster] = useState<Player[]>([]);
  const [status, setStatus] = useState<TransportStatus>('connecting');
  const [links, setLinks] = useState<LinkStatus>(['connecting', 'connecting']);
  const [round, setRound] = useState<Round | null>(null);
  const [results, setResults] = useState<Record<string, PartyResult>>({});
  const tr = useRef<Transport | null>(null);
  const roundRef = useRef<Round | null>(null);
  const mineRef = useRef<PartyResult | null>(null);
  const me = useMemo<Player | null>(() => (code ? { id: myId(), name, role: 'chef', look: myLook('chef'), joinedAt: Date.now() } : null), [code, name]);

  const send = (m: Omit<CxMsg, 'k'>) => tr.current?.send({ k: 'cx', ...m } as CxMsg);
  const announce = () => {
    const rd = roundRef.current;
    if (!rd || !me) return;
    if (rd.who[0] === me.id) send({ t: 'go', r: rd.r, game: rd.game, seed: rd.seed, who: rd.who });
    const mine = mineRef.current;
    if (mine) send({ t: 'done', r: rd.r, score: mine.score, extra: mine.extra, bk: mine.bk });
  };

  useEffect(() => {
    if (!code || !me) return;
    setRoster([]); setStatus('connecting'); setRound(null); setResults({});
    roundRef.current = null; mineRef.current = null;
    const t = createRoomTransport(PREFIX + code, setLinks);
    tr.current = t;
    t.onStatus(setStatus);
    t.onRoster((r) => { setRoster(r); announce(); });
    t.onMessage((msg, from) => {
      if (msg.k !== 'cx') return;
      if (msg.t === 'go') {
        const cur = roundRef.current;
        if (cur && msg.r <= cur.r) return;
        if (!(CHALLENGE_IDS as readonly string[]).includes(msg.game ?? '') || typeof msg.seed !== 'number' || !Array.isArray(msg.who)) return;
        const rd: Round = { r: msg.r, game: msg.game as ChallengeId, seed: msg.seed, who: msg.who.filter((x) => typeof x === 'string').slice(0, 12) };
        if (rd.who[0] !== from) return; // only the chef who started it can start a round
        roundRef.current = rd; mineRef.current = null;
        setRound(rd); setResults({});
      } else if (roundRef.current && msg.r === roundRef.current.r && typeof msg.score === 'number') {
        const res: PartyResult = { score: msg.score, ...(typeof msg.extra === 'string' ? { extra: msg.extra.slice(0, 30) } : {}), ...(msg.bk ? { bk: msg.bk } : {}) };
        setResults((rs) => ({ ...rs, [from]: res }));
      }
    });
    void t.join(me);
    const timer = setInterval(announce, RESEND_MS); // in case a message got lost on the way
    return () => { clearInterval(timer); t.leave(); tr.current = null; };
  }, [code, me]); // eslint-disable-line react-hooks/exhaustive-deps

  const leader = electHost(roster)?.id ?? null;
  return {
    me, roster, status, links, round, results, leader,
    start(game: ChallengeId) {
      if (!me) return;
      const others = joinOrder(roster).map((p) => p.id).filter((id) => id !== me.id);
      const rd: Round = { r: Date.now(), game, seed: Math.floor(Math.random() * 2 ** 31) + 1, who: [me.id, ...others] };
      roundRef.current = rd; mineRef.current = null;
      setRound(rd); setResults({});
      announce();
    },
    finish(res: PartyResult) {
      const rd = roundRef.current;
      if (!rd || !me) return;
      mineRef.current = res;
      setResults((rs) => ({ ...rs, [me.id]: res }));
      announce();
    },
  };
}

/* ---------- lobby ---------- */

function Lobby({ onJoin }: { onJoin: (code: string) => void }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [nearby, setNearby] = useState(false);
  const join = (e: FormEvent) => {
    e.preventDefault();
    const c = normalizeRoomCode(code);
    if (!c) { setErr('Room codes are 4 letters, like BXQK.'); return; }
    onJoin(c);
  };
  return (
    <div className="ch-stage chp-lobby">
      <h3>Challenge your friends</h3>
      <p className="ch-lead">Everyone plays the same challenge on their own phone or computer: the same quiz, the same road, the same mystery basket. Then see who’s the best chef!</p>
      <div className="chp-go">
        <button type="button" className="btn btn-primary btn-lg" onClick={() => onJoin(makeRoomCode())}>Start a room</button>
        <form className="chp-join" onSubmit={join}>
          <label className="vh" htmlFor="chp-code">Room code</label>
          <input id="chp-code" className="input" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setErr(''); }} placeholder="CODE" maxLength={6} autoCapitalize="characters" autoComplete="off" />
          <button type="submit" className="btn btn-soft btn-lg">Join</button>
        </form>
      </div>
      {canPlayNearby() && (
        <p className="chp-nearby">
          <button type="button" className="btn btn-soft" onClick={() => setNearby(true)}>Join nearby (no internet)</button>
          <span className="muted">Same wifi as a friend who started a room? Scan their code.</span>
        </p>
      )}
      {err && <p className="mp-err" role="alert">{err}</p>}
      {nearby && <JoinNearby onClose={() => setNearby(false)} onJoined={(room) => {
        setNearby(false);
        if (room.startsWith(PREFIX)) onJoin(room.slice(PREFIX.length));
        else setErr('That invite is for a kitchen room, not Chef Challenges. Open Play with friends on the main screen to join it.');
      }} />}
    </div>
  );
}

/* ---------- the room ---------- */

export function ChallengeParty({ name, onBack, onRecord }: { name: string; onBack: () => void; onRecord: (id: ChallengeId, won: boolean, score: number) => void }) {
  const [code, setCode] = useState<string | null>(null);
  const party = useParty(code, name);
  const leave = () => { if (code) nearbyHub(PREFIX + code).closeAll(); setCode(null); };
  if (!code) {
    return (
      <>
        <button type="button" className="btn btn-ghost chp-back" onClick={onBack}>← Play on my own</button>
        <Lobby onJoin={setCode} />
      </>
    );
  }
  return <Room code={code} party={party} onLeave={leave} onRecord={onRecord} />;
}

type Party = ReturnType<typeof useParty>;

function Room({ code, party, onLeave, onRecord }: { code: string; party: Party; onLeave: () => void; onRecord: (id: ChallengeId, won: boolean, score: number) => void }) {
  const { me, roster, status, links, round, results, leader } = party;
  const [inviting, setInviting] = useState(false);
  const [picking, setPicking] = useState(false);
  const [copied, setCopied] = useState(false);
  const nearbyN = useNearbyCount(PREFIX + code);
  const names = useMemo(() => uniqueNames(roster), [roster]);
  const here = new Set(roster.map((p) => p.id));
  const isLeader = !!me && leader === me.id;
  const leaderName = leader ? names.get(leader) ?? 'The leader' : 'The leader';
  useEffect(() => { setPicking(false); }, [round?.r]);

  const meId = me?.id ?? '';
  const inRound = !!round && round.who.includes(meId);
  const playing = !!round && inRound && !results[meId];
  const who = round ? round.who.filter((id) => here.has(id) || results[id]) : [];
  const waitingFor = who.filter((id) => !results[id]);
  const final = !!round && !playing && waitingFor.length === 0 && who.length > 0;
  const game = round ? GAMES.find((g) => g.id === round.game)! : null;

  const outcome = useMemo(() => {
    if (!final || !round) return null;
    const entries: PartyEntry[] = who.filter((id) => results[id]).map((id) => ({ id, name: names.get(id) ?? 'Chef', ...results[id] }));
    const { list, votes } = partyResults(round.game, round.seed, entries);
    // show "you" the way the solo games do
    const mine = (s: Standing): Standing => (s.id === meId ? { ...s, id: PLAYER_ID } : s);
    return { list: list.map(mine), votes, winner: list[0]?.id };
  }, [final, round, results]); // eslint-disable-line react-hooks/exhaustive-deps

  const recorded = useRef(0);
  useEffect(() => {
    if (!outcome || !round || !inRound || recorded.current === round.r) return;
    recorded.current = round.r;
    const mine = outcome.list.find((s) => s.id === PLAYER_ID);
    if (mine) onRecord(round.game, outcome.winner === meId && outcome.list.length > 1, mine.score);
  }, [outcome]); // eslint-disable-line react-hooks/exhaustive-deps

  const net = links[0] === 'online';
  const copy = () => navigator.clipboard?.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {});
  const statusText = status === 'online' ? (net ? 'Online' : nearbyN ? 'Nearby' : 'This device only') : status === 'full' ? 'Room full' : status === 'offline' ? 'Offline' : 'Connecting…';

  if (playing && game && round) {
    return (
      <div className="chp-playing">
        <p className="chp-strip">Room {code} · {game.title} with {who.length - 1 === 1 ? '1 friend' : `${who.length - 1} friends`}</p>
        <game.Game key={round.r} name={names.get(meId) ?? 'You'} seed={round.seed} onDone={() => {}} onResult={party.finish} />
      </div>
    );
  }

  return (
    <div className="ch-stage chp-room">
      <div className="chp-head">
        <span className="muted">Room</span>
        <strong className="mp-code-big">{code}</strong>
        <button type="button" className="btn btn-soft btn-sm" onClick={copy}>{copied ? 'Copied!' : 'Copy code'}</button>
        <span className={`mp-status st-${status}`}>{statusText}</span>
        {canPlayNearby() && <button type="button" className="btn btn-soft btn-sm" onClick={() => setInviting(true)}>Add a friend nearby{nearbyN ? ` (${nearbyN})` : ''}</button>}
        <button type="button" className="btn btn-ghost btn-sm chp-leave" onClick={onLeave}>Leave room</button>
      </div>
      {inviting && <InviteNearby code={PREFIX + code} onClose={() => setInviting(false)} />}
      {status === 'online' && !net && links[0] !== 'connecting' && (
        <p className="mp-note">No internet right now, so friends can’t join with the code. Friends on the same wifi can join: tap <strong>Add a friend nearby</strong>.</p>
      )}

      <ul className="chp-players" aria-label="Chefs in the room">
        {joinOrder(roster).map((p) => {
          const st = !round || !round.who.includes(p.id) ? (round ? 'next round' : '') : results[p.id] ? '✓ done' : 'playing';
          return (
            <li key={p.id} className={p.id === meId ? 'me' : ''}>
              <Chef look={p.look} mood={results[p.id] ? 'happy' : 'waiting'} size={52} />
              <b>{names.get(p.id)}{p.id === meId && <small> (you)</small>}</b>
              <small>{p.id === leader ? 'picks the challenge' : ''}{st && <> {st}</>}</small>
            </li>
          );
        })}
      </ul>

      {round && game && !final && (
        <div className="ch-stage center">
          <h3>{game.title}</h3>
          {inRound ? <p className="ch-lead">Nice work! Waiting for {waitingFor.map((id) => names.get(id) ?? 'a friend').join(', ')} to finish…</p>
            : <p className="ch-lead">Your friends are playing {game.title}. You’ll join the next challenge.</p>}
        </div>
      )}

      {final && outcome && game && !picking && (
        <div className="ch-stage center">
          {outcome.list.length > 1 ? <Verdict list={outcome.list} name={names.get(meId) ?? 'You'} won={outcome.winner === meId} />
            : <p className="ch-lead">Your friends left, so it’s just you this time.</p>}
          {outcome.votes.length > 0 && (
            <ul className="ch-votes chp-votes">
              {outcome.votes.map((v) => {
                const who2 = outcome.list.find((s) => s.id === v.winner || (v.winner === meId && s.id === PLAYER_ID));
                return (
                  <li key={v.diner.id}>
                    <Customer look={v.diner.look} mood={v.winner === meId ? 'happy' : 'ok'} size={48} />
                    <span><b>{v.diner.name}</b> votes for <b>{who2?.name}</b></span>
                  </li>
                );
              })}
            </ul>
          )}
          <Standings list={outcome.list} unit={game.unit} />
          {isLeader ? <button type="button" className="btn btn-primary btn-lg" onClick={() => setPicking(true)} autoFocus>Next challenge</button>
            : <p className="ch-hint">Waiting for {leaderName} to pick the next challenge…</p>}
        </div>
      )}

      {(!round || picking) && (isLeader ? (
        <div className="ch-stage">
          <h3>Pick a challenge for everyone</h3>
          {roster.length < 2 && <p className="ch-hint">Waiting for friends to join with the code <strong>{code}</strong>… You can start now, and anyone who joins later plays the next one.</p>}
          <ul className="ch-cards">
            {GAMES.map((g) => (
              <li key={g.id}>
                <button type="button" className="ch-card" onClick={() => party.start(g.id)}>
                  <Pic className="ch-emoji" name={g.title} />
                  <b>{g.title}</b>
                  <small>{g.blurb}</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : !round && (
        <p className="ch-lead chp-wait">Waiting for {leaderName} to pick a challenge…</p>
      ))}
    </div>
  );
}
