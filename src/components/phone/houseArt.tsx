// Little drawings of a house for the Homes app: the front of it (roof, door, windows, garden) and a floor plan of
// each floor. Drawn from the house's plan (game/home.ts) and style (game/houseStyle.ts), the same things the 3D
// house is built from, so the drawing and the house you walk round match.

import { HOUSE_BY } from '../../game/drive';
import type { Plan, RoomKind } from '../../game/home';
import type { HouseStyle } from '../../game/houseStyle';

const FH = 2.8;

/** The front of the house, as you'd see it from the pavement. */
export function HouseFront({ id, plan, style, className }: { id: string; plan: Plan; style: HouseStyle; className?: string }) {
  const h = HOUSE_BY[id];
  if (!h) return null;
  const { x0, x1 } = plan.bounds, W = x1 - x0, H = plan.floors * FH;
  const roofH = style.roof === 'flat' ? 0.45 : style.roof === 'twin' ? 1.9 : 2.4;
  // the house and its garden, with sky above to fill a 16:10 picture
  const yard = W / 2 + 3;
  const tall = H + roofH + 0.9 + 1.6, ground = 0;
  const vw = Math.max(yard * 2, tall * 1.6), vh = vw / 1.6;
  const top = 1.6 - vh;
  const vb = `${-vw / 2} ${top} ${vw} ${vh}`;
  const hall = plan.rooms.find((r) => r.kind === 'hall' && r.floor === 0);
  const doorX = hall ? (hall.x0 + hall.x1) / 2 : 0;
  // windows: across each floor, keeping clear of the front door
  const wins: { x: number; y: number }[] = [];
  const nW = Math.max(2, Math.round(W / 2.6));
  for (let f = 0; f < plan.floors; f++) for (let i = 0; i < nW; i++) {
    const x = x0 + ((i + 0.5) * W) / nW;
    if (f === 0 && Math.abs(x - doorX) < 1.3) continue;
    wins.push({ x, y: -(f * FH + 1.7) });
  }
  const roof = (() => {
    const y = -H, o = 0.5;
    switch (style.roof) {
      case 'flat': return <rect x={x0 - 0.25} y={y - roofH} width={W + 0.5} height={roofH} fill={h.trim} />;
      case 'hip': return <path d={`M${x0 - o} ${y}L${x0 + W * 0.28} ${y - roofH}H${x1 - W * 0.28}L${x1 + o} ${y}Z`} fill={h.color} stroke={h.trim} strokeWidth=".2" />;
      case 'twin': {
        const m = (x0 + x1) / 2;
        return <path d={`M${x0 - o} ${y}L${(x0 + m) / 2} ${y - roofH}L${m} ${y}L${(m + x1) / 2} ${y - roofH}L${x1 + o} ${y}Z`} fill={h.color} stroke={h.trim} strokeWidth=".2" />;
      }
      default: return <path d={`M${x0 - o} ${y}L${(x0 + x1) / 2} ${y - roofH}L${x1 + o} ${y}Z`} fill={h.color} stroke={h.trim} strokeWidth=".2" />;
    }
  })();
  const chimX = (x0 + x1) / 2 + style.chimneySide * W * 0.25;
  const winPath = (x: number, y: number) => {
    const w = 1.1, hh = style.window === 'tall' ? 1.5 : 1.1;
    return style.window === 'arched'
      ? `M${x - w / 2} ${y + hh / 2}V${y - hh / 2 + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w / 2} ${y - hh / 2 + w / 2}V${y + hh / 2}Z`
      : `M${x - w / 2} ${y - hh / 2}h${w}v${hh}h${-w}Z`;
  };
  const fenceY = 1.05;
  return (
    <svg className={className} viewBox={vb} role="img" aria-label={`The front of ${h.label}`} preserveAspectRatio="xMidYMax meet">
      <rect x={-vw / 2} y={top} width={vw} height={-top} fill="#CFE9F7" />
      <rect x={-vw / 2} y={ground} width={vw} height="1.6" fill="#8FD86B" />
      {/* trees behind the fence */}
      {style.trees.map((t, i) => {
        const tx = Math.sign(t.x) * (W / 2 + 0.7 + Math.abs(t.x) * 1.2);
        return (
          <g key={i}>
            <rect x={tx - 0.15} y={-1.6} width=".3" height="1.6" fill="#7A5230" />
            {t.kind === 'pine'
              ? <path d={`M${tx - 1.2} -1.2L${tx} -5L${tx + 1.2} -1.2Z`} fill="#2F7A44" />
              : <circle cx={tx} cy={-2.7} r="1.35" fill={t.kind === 'blossom' ? '#F2A6C4' : '#4A9A56'} />}
          </g>
        );
      })}
      {style.chimney && style.roof !== 'flat' && <rect x={chimX - 0.35} y={-H - roofH - 0.3} width=".7" height={roofH} fill="#A0522D" />}
      {roof}
      <rect x={x0} y={-H} width={W} height={H} fill={h.wall} stroke="rgba(0,0,0,.18)" strokeWidth=".08" />
      {style.siding === 'boards' && Array.from({ length: Math.floor(H / 0.45) }, (_, i) => <line key={i} x1={x0} x2={x1} y1={-(i + 1) * 0.45} y2={-(i + 1) * 0.45} stroke="rgba(0,0,0,.08)" strokeWidth=".05" />)}
      {style.siding === 'bricks' && <rect x={x0} y={-0.8} width={W} height=".8" fill="rgba(160,82,45,.35)" />}
      {plan.floors > 1 && <line x1={x0} x2={x1} y1={-FH} y2={-FH} stroke="rgba(0,0,0,.15)" strokeWidth=".1" />}
      {wins.map((w, i) => (
        <g key={i}>
          {style.shutters && <><rect x={w.x - 0.95} y={w.y - 0.6} width=".32" height="1.2" fill={style.shutters} /><rect x={w.x + 0.63} y={w.y - 0.6} width=".32" height="1.2" fill={style.shutters} /></>}
          <path d={winPath(w.x, w.y)} fill="#BFE3F2" stroke="#FFFFFF" strokeWidth=".14" />
          {style.windowBoxes && <rect x={w.x - 0.6} y={w.y + (style.window === 'tall' ? 0.75 : 0.55)} width="1.2" height=".28" fill={style.flowers[i % style.flowers.length]} />}
        </g>
      ))}
      {style.porch && <><rect x={doorX - 1.1} y={-2.75} width="2.2" height=".25" fill={h.trim} /><rect x={doorX - 1.05} y={-2.5} width=".12" height="2.5" fill="#FFFFFF" /><rect x={doorX + 0.93} y={-2.5} width=".12" height="2.5" fill="#FFFFFF" /></>}
      <rect x={doorX - 0.55} y={-2.1} width="1.1" height="2.1" rx=".12" fill={style.door} />
      <circle cx={doorX + 0.3} cy={-1.05} r=".08" fill="#FFD45C" />
      {/* the path and the fence */}
      <path d={`M${doorX - 0.6} 0L${doorX - 0.9} 1.6H${doorX + 0.9}L${doorX + 0.6} 0Z`} fill={style.path === 'bricks' ? '#C26A4A' : style.path === 'gravel' ? '#D8CFC0' : '#BDB6AA'} />
      {style.fence === 'hedge' && <><rect x={-yard} y={fenceY - 0.7} width={yard + doorX - 1.1} height=".75" rx=".3" fill="#3E8A4A" /><rect x={doorX + 1.1} y={fenceY - 0.7} width={yard - doorX - 1.1} height=".75" rx=".3" fill="#3E8A4A" /></>}
      {(style.fence === 'picket' || style.fence === 'stone') && Array.from({ length: Math.floor(yard * 2 / 0.5) }, (_, i) => {
        const x = -yard + i * 0.5 + 0.1;
        if (Math.abs(x - doorX) < 1.1) return null;
        return style.fence === 'picket'
          ? <path key={i} d={`M${x} ${fenceY}v-.7l.15-.15.15.15v.7Z`} fill={style.fenceColor} />
          : <rect key={i} x={x - 0.1} y={fenceY - 0.5} width=".48" height=".5" fill="#A9A39A" stroke="#8A847C" strokeWidth=".04" />;
      })}
      {style.postbox && <rect x={doorX + 1.4} y={fenceY - 1.1} width=".45" height=".4" rx=".08" fill={style.postbox} />}
    </svg>
  );
}

const ROOM_COLOURS: Record<RoomKind, string> = {
  hall: '#EDE3D2', landing: '#EDE3D2', kitchen: '#FFE29A', living: '#BFE3F2', bedroom: '#F7C8DC', guest: '#E8D3F2',
  library: '#D4E8C2', bathroom: '#C9F2EC', games: '#FFD2B3',
};
const ROOM_ICON: Partial<Record<RoomKind, string>> = { kitchen: '🍳', living: '🛋️', bedroom: '🛏️', guest: '🛏️', library: '📚', bathroom: '🛁', games: '🎮' };

/** One floor of the house from above, the front door at the bottom. */
export function FloorPlan({ plan, floor, className }: { plan: Plan; floor: number; className?: string }) {
  const { x0, z0, x1, z1 } = plan.bounds;
  const rooms = plan.rooms.filter((r) => r.floor === floor);
  const hall = plan.rooms.find((r) => r.kind === 'hall' && r.floor === 0);
  const st = plan.stairs?.box;
  const pad = 0.6;
  return (
    <svg className={className} viewBox={`${x0 - pad} ${z0 - pad} ${x1 - x0 + pad * 2} ${z1 - z0 + pad * 2 + 0.6}`} role="img"
      aria-label={`${floor ? 'Upstairs' : plan.floors > 1 ? 'Downstairs' : 'The floor plan'}: ${rooms.filter((r) => r.kind !== 'hall' && r.kind !== 'landing').map((r) => r.name).join(', ')}`}>
      {rooms.map((r) => {
        const w = r.x1 - r.x0, d = r.z1 - r.z0, small = Math.min(w, d) < 2.6;
        return (
          <g key={r.id}>
            <rect x={r.x0} y={r.z0} width={w} height={d} fill={ROOM_COLOURS[r.kind]} stroke="#4A3A2A" strokeWidth=".12" />
            {r.kind !== 'hall' && r.kind !== 'landing' && (
              <>
                <text x={r.x0 + w / 2} y={r.z0 + d / 2 - (small ? 0 : 0.25)} fontSize={small ? 0.62 : 0.85} textAnchor="middle" dominantBaseline="middle">{ROOM_ICON[r.kind]}</text>
                {!small && <text x={r.x0 + w / 2} y={r.z0 + d / 2 + 0.75} fontSize=".5" textAnchor="middle" className="hm-plan-name">{r.name}</text>}
              </>
            )}
          </g>
        );
      })}
      {st && <g>{Array.from({ length: 6 }, (_, i) => <line key={i} x1={st.x0} x2={st.x1} y1={st.z0 + ((i + 0.5) * (st.z1 - st.z0)) / 6} y2={st.z0 + ((i + 0.5) * (st.z1 - st.z0)) / 6} stroke="#7A5230" strokeWidth=".08" />)}<rect x={st.x0} y={st.z0} width={st.x1 - st.x0} height={st.z1 - st.z0} fill="none" stroke="#7A5230" strokeWidth=".1" /></g>}
      {plan.doors.filter((d) => d.floor === floor).map((d, i) => d.along === 'x'
        ? <line key={i} x1={d.x - d.w / 2} x2={d.x + d.w / 2} y1={d.z} y2={d.z} stroke={ROOM_COLOURS.hall} strokeWidth=".22" />
        : <line key={i} x1={d.x} x2={d.x} y1={d.z - d.w / 2} y2={d.z + d.w / 2} stroke={ROOM_COLOURS.hall} strokeWidth=".22" />)}
      {floor === 0 && hall && (
        <g>
          <line x1={(hall.x0 + hall.x1) / 2 - 0.6} x2={(hall.x0 + hall.x1) / 2 + 0.6} y1={z1} y2={z1} stroke="#C8321F" strokeWidth=".3" />
          <text x={(hall.x0 + hall.x1) / 2} y={z1 + 0.75} fontSize=".45" textAnchor="middle" className="hm-plan-name">Front door</text>
        </g>
      )}
    </svg>
  );
}
