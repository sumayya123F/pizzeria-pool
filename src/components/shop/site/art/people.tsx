import type { Look } from '../../../../game/shop';
import { ST, thin, INK, col, dark, light, ghost, first, star, Badge, Pat, spots, type ShopArt } from './common';

/* ---------- pets: the animal, its bowl and treats ---------- */

export function Pet({ id, x, y, s = 1 }: { id: string; x: number; y: number; s?: number }) {
  const eyes = (dx = 7, dy = -4) => <><circle cx={-dx} cy={dy} r="2.6" fill={INK} /><circle cx={dx} cy={dy} r="2.6" fill={INK} /><circle cx={-dx + 0.8} cy={dy - 0.8} r=".8" fill="#fff" /><circle cx={dx + 0.8} cy={dy - 0.8} r=".8" fill="#fff" /></>;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {id === 'puppy' && (<><ellipse cy="26" rx="20" ry="16" fill="#C98E62" {...thin} /><circle r="18" fill="#C98E62" {...thin} /><path d="M-16-10q-10 6-6 22q8-2 8-14zM16-10q10 6 6 22q-8-2-8-14z" fill="#8A5A2B" {...thin} />{eyes()}<ellipse cy="5" rx="7" ry="5" fill="#E8C49A" /><ellipse cy="2" rx="3" ry="2.2" fill={INK} /><path d="M0 8q0 5 4 6" stroke="#E86A7A" strokeWidth="3" fill="none" strokeLinecap="round" /></>)}
      {id === 'kitten' && (<><ellipse cy="26" rx="18" ry="15" fill="#F0A050" {...thin} /><path d="M20 30q16-4 12-22" stroke="#F0A050" strokeWidth="6" fill="none" strokeLinecap="round" /><path d="M-16-6l-2-18 12 8zM16-6l2-18-12 8z" fill="#F0A050" {...thin} /><circle r="17" fill="#F0A050" {...thin} /><path d="M-8-15l3 7M0-17v7M8-15l-3 7" stroke="#C97A30" strokeWidth="2" />{eyes()}<path d="M-2 3l2 2 2-2z" fill="#E86A7A" /><path d="M-20 3h10M-20 7l10-2M20 3h-10M20 7l-10-2" stroke={INK} strokeWidth="1" /></>)}
      {id === 'bunny' && (<><ellipse cy="26" rx="18" ry="15" fill="#E8E2DA" {...thin} /><ellipse cx="-7" cy="-28" rx="5" ry="16" fill="#E8E2DA" {...thin} /><ellipse cx="7" cy="-28" rx="5" ry="16" fill="#E8E2DA" {...thin} /><ellipse cx="-7" cy="-28" rx="2.4" ry="11" fill="#FF9EC4" /><ellipse cx="7" cy="-28" rx="2.4" ry="11" fill="#FF9EC4" /><circle r="16" fill="#E8E2DA" {...thin} />{eyes(6)}<path d="M-2 3l2 2 2-2z" fill="#FF7FA8" /><rect x="-3" y="7" width="6" height="5" fill="#fff" {...thin} /></>)}
      {id === 'fish' && (<><circle cy="10" r="30" fill="#CFEFFA" opacity=".8" {...thin} /><path d="M-30 14q30 10 60 0" stroke="#9AD8F0" strokeWidth="2" fill="none" /><g transform="translate(-2 8)"><path d="M14 0l12-9v18z" fill="#FF8C2A" {...thin} /><ellipse rx="16" ry="11" fill="#FF8C2A" {...thin} /><circle cx="-7" cy="-2" r="2.4" fill={INK} /><path d="M-2-8q4 8 0 16" stroke="#F7B23B" strokeWidth="2" fill="none" /></g><circle cx="16" cy="-6" r="2.5" fill="none" stroke="#7FC8E6" /><circle cx="20" cy="-14" r="1.8" fill="none" stroke="#7FC8E6" /></>)}
      {id === 'hamster' && (<><ellipse cy="14" rx="24" ry="20" fill="#E0A867" {...thin} /><circle cx="-14" cy="-6" r="5" fill="#E0A867" {...thin} /><circle cx="14" cy="-6" r="5" fill="#E0A867" {...thin} /><ellipse cy="18" rx="14" ry="12" fill="#FFF3E0" /><circle cx="-12" cy="8" r="5" fill="#F7B7A3" opacity=".7" /><circle cx="12" cy="8" r="5" fill="#F7B7A3" opacity=".7" />{eyes(7, 2)}<path d="M-2 8l2 2 2-2z" fill="#E86A7A" /></>)}
      {id === 'parrot' && (<><path d="M-30 40h60" stroke="#8A5A2B" strokeWidth="5" strokeLinecap="round" /><ellipse cy="16" rx="14" ry="22" fill="#3FB34F" {...thin} /><path d="M-4 30l-4 18 8-6 6 8-2-18z" fill="#2E5FB8" {...thin} /><circle cy="-10" r="13" fill="#3FB34F" {...thin} /><path d="M2-12q12 0 10 12q-4-6-10-4z" fill="#FFC93C" {...thin} /><circle cx="-3" cy="-13" r="2.4" fill={INK} /><path d="M-10 8q6 10 0 22" stroke="#E63B2E" strokeWidth="5" fill="none" /></>)}
    </g>
  );
}

function Food({ id, x, y, s = 1 }: { id: string; x: number; y: number; s?: number }) {
  const c = col('Pets', 'food', id);
  const c2 = col('Pets', 'food', id, 'color2');
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {id === 'carrot'
        ? <><path d="M-14 0l24-6-2 8z" fill={c} {...thin} /><path d="M10-6l6-4M10-4l7 0" stroke={c2} strokeWidth="2.5" /><path d="M-10 4l20-2-2 6z" fill={c} {...thin} /></>
        : <>{[[-10, 0], [-3, -3], [4, 0], [11, -2], [-6, 3], [7, 3], [0, 1]].map(([fx, fy], i) => <circle key={i} cx={fx} cy={fy} r={id === 'seeds' ? 2.4 : 3.6} fill={i % 2 ? c2 : c} {...(id === 'seeds' ? {} : thin)} />)}</>}
    </g>
  );
}

function Treat({ id, x, y, s = 1 }: { id: string; x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {id === 'bone' && <path d="M-9-2a3.5 3.5 0 1 1 3-4h12a3.5 3.5 0 1 1 3 4a3.5 3.5 0 1 1-3 4h-12a3.5 3.5 0 1 1-3-4z" fill="#D9A066" {...thin} />}
      {id === 'berry' && <><circle r="5.5" fill="#8E3FA3" {...thin} /><path d="M0-5l2-4" stroke="#3E8A2E" strokeWidth="2" /></>}
      {id === 'apple' && <><path d="M-6-4h12l-2 9h-8z" fill="#F7E2B0" {...thin} /><path d="M-6-4h12" stroke="#E63B2E" strokeWidth="3" /></>}
    </g>
  );
}

const Pets: ShopArt = {
  item: (b) => {
    const pet = first(b, 'pet');
    const bowl = first(b, 'bowl');
    const food = first(b, 'food');
    const tr = b.treats ?? [];
    return (
      <g>
        <path d="M0 160h200v40H0z" fill="#E9DCC6" />
        <path d="M0 160h200" stroke="#CDBB9C" strokeWidth="3" />
        {!pet ? <ellipse cx="66" cy="118" rx="36" ry="44" {...ghost} /> : <Pet id={pet} x={66} y={pet === 'fish' ? 118 : 116} s={1.45} />}
        {!bowl ? <path d="M124 154h60l-6 18h-48z" {...ghost} /> : (
          <g>
            {food && <Food id={food} x={154} y={152} s={1.25} />}
            <path d="M122 152h64l-7 22h-50z" fill={col('Pets', 'bowl', bowl)} {...ST} />
            <path d="M126 160h56" stroke="#fff" strokeWidth="3" opacity=".4" />
          </g>
        )}
        {!bowl && food && <Food id={food} x={154} y={150} s={1.25} />}
        {tr.map((id, i) => <Treat key={i} id={id} x={112 + i * 17} y={188} s={1.2} />)}
      </g>
    );
  },
  icon: (slot, o) => {
    if (slot === 'pet') return <Pet id={o.id} x={0} y={o.id === 'fish' ? -4 : o.id === 'bunny' ? 4 : -2} s={o.id === 'parrot' || o.id === 'bunny' ? 0.48 : 0.55} />;
    if (slot === 'bowl') return <path d="M-16-4h32l-4 14h-24z" fill={o.color} {...ST} />;
    if (slot === 'food') return <g><Food id={o.id} x={0} y={-2} s={1.2} /><path d="M-16 4h32l-4 10h-24z" fill="#C9CED3" {...thin} /></g>;
    return <Treat id={o.id} x={0} y={0} s={2} />;
  },
};

/* ---------- barber: a customer's head ---------- */

function Hair({ style, c, front }: { style: string; c: string; front: boolean }) {
  const d = dark(c, 0.25);
  // `front` draws the part that goes over the face; the rest is behind the head
  if (style === 'messy') return front
    ? <path d="M58 82q-4-36 42-38q46 2 42 38q-8-16-20-12q-8-10-22-4q-14-8-24 2q-12-4-18 14z" fill={c} {...ST} />
    : <path d="M52 92q-10 50 10 70h76q20-20 10-70z" fill={c} {...ST} />;
  if (style === 'buzz') return front ? <path d="M58 86q0-38 42-38t42 38q-6-14-42-16q-36 2-42 16z" fill={c} stroke={d} strokeWidth="2" strokeDasharray="1 3" /> : null;
  if (style === 'bob') return front
    ? <path d="M56 96q-6-50 44-50t44 50q-10-24-44-26q-26 0-34 10q-6 8-10 16z" fill={c} {...ST} />
    : <path d="M50 92q-6 40 8 52h84q14-12 8-52z" fill={c} {...ST} />;
  if (style === 'spiky') return front ? <path d="M58 84l-6-26 16 10 2-26 14 18 8-26 10 24 12-22 4 26 16-14-2 26 10-6-6 22q-16-12-42-12t-42 12z" fill={c} {...ST} /> : null;
  if (style === 'curly') return front
    ? <g fill={c} {...thin}>{[[62, 72], [72, 56], [88, 48], [104, 46], [120, 50], [134, 60], [140, 76], [58, 88], [142, 92]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="12" />)}</g>
    : <g fill={c} {...thin}>{[[54, 104], [146, 104], [56, 118], [144, 118]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="11" />)}</g>;
  if (style === 'mohawk') return front ? <g><path d="M60 84q0-20 40-30q40 10 40 30q-20-12-40-12t-40 12z" fill={d} opacity=".35" /><path d="M88 70l-4-30 8 10 4-16 6 14 6-12 4 14 6-8-4 28z" fill={c} {...ST} /></g> : null;
  if (style === 'bun') return front
    ? <g><circle cx="100" cy="34" r="16" fill={c} {...ST} /><path d="M58 88q-2-42 42-42t42 42q-10-22-42-22t-42 22z" fill={c} {...ST} /><path d="M88 46q12 6 24 0" stroke={d} strokeWidth="3" fill="none" /></g>
    : null;
  return null;
}

function Head({ look, children, behind }: { look: Look; children?: React.ReactNode; behind?: React.ReactNode }) {
  return (
    <g>
      <path d="M30 200q0-46 70-50q70 4 70 50z" fill="#2B2E3A" />
      <path d="M30 200q0-46 70-50q70 4 70 50" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="10 8" opacity=".4" />
      {behind}
      <rect x="88" y="134" width="24" height="20" rx="6" fill={look.skin} />
      <ellipse cx="58" cy="100" rx="7" ry="10" fill={look.skin} {...thin} />
      <ellipse cx="142" cy="100" rx="7" ry="10" fill={look.skin} {...thin} />
      <ellipse cx="100" cy="98" rx="42" ry="48" fill={look.skin} {...ST} />
      <circle cx="84" cy="100" r="4" fill={INK} /><circle cx="116" cy="100" r="4" fill={INK} />
      <path d="M78 88q6-4 12 0M110 88q6-4 12 0" stroke={INK} strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <path d="M100 104q-3 8 2 10" stroke={dark(look.skin, 0.25)} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M86 122q14 12 28 0" stroke={INK} strokeWidth="3" fill="#fff" strokeLinecap="round" />
      <circle cx="74" cy="114" r="5" fill="#F28B82" opacity=".45" /><circle cx="126" cy="114" r="5" fill="#F28B82" opacity=".45" />
      {children}
    </g>
  );
}

const ME: Look = { skin: '#E8B48F', hair: '#5A3A22', hairStyle: 1, shirt: '#3B6FB6' };

const Barber: ShopArt = {
  item: (b, { look }) => {
    const lk = look ?? ME;
    const st = first(b, 'style') ?? 'messy';
    const c = first(b, 'colour') ? col('Barber', 'colour', first(b, 'colour')) : lk.hair;
    const fin = first(b, 'finish');
    return (
      <g>
        <Head look={lk} behind={<Hair style={st} c={c} front={false} />}>
          <Hair style={st} c={c} front />
          {fin === 'clip' && <path d={star(132, 70, 10, 4.5)} fill="#FFC93C" {...ST} />}
          {fin === 'band' && <path d="M58 80q42-34 84 0" stroke="#E63B2E" strokeWidth="8" fill="none" strokeLinecap="round" />}
          {fin === 'bow' && <g transform="translate(134 62) scale(.7)"><path d="M0 0C-8-12-22-12-20 0C-22 12-8 12 0 0Z" fill="#FF7FA8" {...ST} /><path d="M0 0C8-12 22-12 20 0C22 12 8 12 0 0Z" fill="#FF7FA8" {...ST} /><circle r="5" fill="#E0508A" /></g>}
          {fin === 'glitter' && [[70, 60], [96, 50], [124, 58], [84, 66], [112, 66], [136, 76]].map(([x, y], i) => <path key={i} d={star(x, y, 5, 2)} fill={['#C9A7FF', '#FFF', '#FFD24A'][i % 3]} stroke="#8E6BE0" strokeWidth=".6" />)}
        </Head>
        {st === 'messy' && <text x="100" y="22" textAnchor="middle" fontSize="11" fontWeight="800" fill="#8A8F98">needs a cut!</text>}
      </g>
    );
  },
  icon: (slot, o) => {
    if (slot === 'style') return <g transform="scale(.3) translate(-100 -92)"><Hair style={o.id} c="#5A3A22" front={false} /><ellipse cx="100" cy="98" rx="42" ry="48" fill="#E8B48F" stroke={INK} strokeWidth="6" /><Hair style={o.id} c="#5A3A22" front /></g>;
    if (slot === 'colour') return <g><path d="M-12 14q-6-26 12-30q18 4 12 30q-4-12-12-14q-8 2-12 14z" fill={o.color} {...ST} /></g>;
    if (o.id === 'clip') return <path d={star(0, 0, 15, 6.5)} fill="#FFC93C" {...ST} />;
    if (o.id === 'band') return <path d="M-16 8q16-26 32 0" stroke="#E63B2E" strokeWidth="7" fill="none" strokeLinecap="round" />;
    if (o.id === 'bow') return <g><path d="M0 0C-8-12-22-12-20 0C-22 12-8 12 0 0Z" fill="#FF7FA8" {...ST} /><path d="M0 0C8-12 22-12 20 0C22 12 8 12 0 0Z" fill="#FF7FA8" {...ST} /><circle r="5" fill="#E0508A" /></g>;
    return <g>{[[-8, -6], [6, -8], [0, 6], [10, 8], [-10, 9]].map(([x, y], i) => <path key={i} d={star(x, y, 6, 2.4)} fill={['#C9A7FF', '#FFD24A'][i % 2]} stroke="#8E6BE0" strokeWidth=".8" />)}</g>;
  },
};

/* ---------- tailor: a garment on a hanger ---------- */

const GARMENT: Record<string, string> = {
  tee: 'M74 50l-34 18 12 26 18-8v84h60V86l18 8 12-26-34-18q-10 12-26 12t-26-12z',
  shirt: 'M76 50l-36 16 4 96h22V92h68v70h22l4-96-36-16-24 14z',
  hoodie: 'M72 54l-34 16 6 92h22V96h68v66h22l6-92-34-16q-6-26-28-26t-28 26z',
  dress: 'M80 48l-14 10 8 34-30 80h112l-30-80 8-34-14-10q-8 10-20 10t-20-10z',
};
const PAT_KIND: Record<string, 'plain' | 'stripes' | 'dots' | 'checks' | 'stars'> = { plain: 'plain', stripes: 'stripes', dots: 'dots', checks: 'checks', stars: 'stars' };

const Tailor: ShopArt = {
  item: (b, { uid }) => {
    const cut = first(b, 'cut');
    const cl = first(b, 'cloth');
    const pt = first(b, 'pattern') ?? 'plain';
    const c = cl ? col('Tailor', 'cloth', cl) : '#EDE8DF';
    const fg = cl === 'white' ? '#3B6FD0' : cl === 'yellow' ? '#C42F20' : '#FFFFFF';
    const btn = b.buttons ?? [];
    const by0 = cut === 'dress' ? 62 : cut === 'hoodie' ? 102 : 70;
    const step = cut === 'dress' ? 7 : Math.min(15, 84 / Math.max(1, btn.length));
    return (
      <g>
        <defs><Pat id={uid + 'c'} kind={PAT_KIND[pt] ?? 'plain'} bg={c} fg={pt === 'stars' ? '#FFD24A' : fg} size={pt === 'checks' ? 16 : 13} /></defs>
        <path d="M100 18v14" stroke="#8A8F98" strokeWidth="3" />
        <path d="M100 14a6 6 0 1 1 6 6" stroke="#8A8F98" strokeWidth="3" fill="none" />
        <path d="M56 54l44-22 44 22" stroke="#B9803E" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {!cut ? <path d={GARMENT.shirt} {...ghost} /> : <path d={GARMENT[cut]} fill={`url(#${uid}c)`} {...ST} />}
        {cut === 'shirt' && <><path d="M76 50l12 22 12-8 12 8 12-22" fill={light(c, 0.3)} {...ST} /><path d="M100 64v98" stroke={dark(c, 0.3)} strokeWidth="2" /></>}
        {cut === 'hoodie' && <><path d="M76 56q24 22 48 0" fill="none" stroke={dark(c, 0.3)} strokeWidth="3" /><path d="M76 130h48v24H76z" fill={dark(c, 0.1)} opacity=".6" {...thin} /><path d="M94 62v20M106 62v20" stroke="#fff" strokeWidth="2.4" /></>}
        {cut === 'dress' && <path d="M68 96h64" stroke={dark(c, 0.3)} strokeWidth="3" />}
        {btn.map((id, i) => <g key={i} transform={`translate(${cut === 'dress' ? 100 : 100} ${by0 + i * step})`}><circle r="4.6" fill={col('Tailor', 'buttons', id)} stroke={col('Tailor', 'buttons', id, 'color2')} strokeWidth="1.4" /><circle cx="-1.3" r=".9" fill={INK} opacity=".5" /><circle cx="1.3" r=".9" fill={INK} opacity=".5" /></g>)}
      </g>
    );
  },
  icon: (slot, o, uid) => {
    if (slot === 'cut') return <g transform="scale(.2) translate(-100 -104)"><path d={GARMENT[o.id]} fill="#C9CED3" stroke={INK} strokeWidth="9" strokeLinejoin="round" /></g>;
    if (slot === 'cloth') return <g><path d="M-16-12h28l4 4v20h-32z" fill={o.color} {...ST} /><path d="M12-12v4h4" fill="none" {...thin} /></g>;
    if (slot === 'pattern') return <g><defs><Pat id={uid + o.id} kind={PAT_KIND[o.id] ?? 'plain'} bg="#8FA8D8" fg={o.id === 'stars' ? '#FFD24A' : '#fff'} size={10} /></defs><rect x="-15" y="-15" width="30" height="30" rx="8" fill={`url(#${uid + o.id})`} {...ST} /></g>;
    return <g><circle r="11" fill={o.color} stroke={o.color2} strokeWidth="2.4" /><circle cx="-3.5" cy="-2" r="1.6" fill={INK} opacity=".5" /><circle cx="3.5" cy="-2" r="1.6" fill={INK} opacity=".5" /><circle cx="-3.5" cy="3" r="1.6" fill={INK} opacity=".5" /><circle cx="3.5" cy="3" r="1.6" fill={INK} opacity=".5" /></g>;
  },
};

/* ---------- pharmacy: a vitamin bottle ---------- */

function Pill({ c, c2, x, y, k = 0, s = 1 }: { c: string; c2: string; x: number; y: number; k?: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${(k * 53) % 180}) scale(${s})`}>
      {k % 2 ? <circle r="6" fill={c} {...thin} /> : <><rect x="-9" y="-4.5" width="18" height="9" rx="4.5" fill={c} {...thin} /><path d="M0-4.5a4.5 4.5 0 0 1 0 9h9v-9z" fill={c2} opacity=".9" /></>}
      <path d="M-3-2q2-2 4-2" stroke="#fff" strokeWidth="1.5" opacity=".7" />
    </g>
  );
}

const Pharmacy: ShopArt = {
  item: (b) => {
    const bt = first(b, 'bottle');
    const pills = b.pills ?? [];
    const lb = first(b, 'label');
    const bc = bt ? col('Pharmacy', 'bottle', bt) : '';
    const at = spots(pills.length, 66, 112, 68, 58, 4);
    return (
      <g>
        <ellipse cx="100" cy="186" rx="60" ry="6" fill="rgba(0,0,0,.08)" />
        {!bt ? <rect x="56" y="54" width="88" height="128" rx="16" {...ghost} /> : (
          <g>
            <rect x="70" y="30" width="60" height="26" rx="6" fill={bt === 'white' ? '#2F8F46' : '#F4F4F0'} {...ST} />
            <path d="M76 36v14M84 36v14M92 36v14M100 36v14M108 36v14M116 36v14M124 36v14" stroke={INK} strokeWidth="1" opacity=".25" />
            <rect x="56" y="54" width="88" height="128" rx="16" fill={bc} opacity={bt === 'white' ? 0.55 : 0.5} {...ST} />
          </g>
        )}
        {pills.map((id, i) => <Pill key={i} c={col('Pharmacy', 'pills', id)} c2={col('Pharmacy', 'pills', id, 'color2')} x={at[i][0]} y={at[i][1]} k={i} s={1.05} />)}
        {bt && <rect x="56" y="54" width="88" height="128" rx="16" fill="none" {...ST} />}
        {bt && <path d="M64 70q0-8 8-8" stroke="#fff" strokeWidth="4" fill="none" opacity=".6" strokeLinecap="round" />}
        {lb && (
          <g>
            <rect x="60" y="68" width="80" height="38" rx="5" fill="#FFFDF6" {...ST} />
            <g transform="translate(78 87)">
              {lb === 'sun' && <><circle r="7" fill="#FFC93C" />{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M0-10v-3" stroke="#E0A000" strokeWidth="2.2" transform={`rotate(${a})`} />)}</>}
              {lb === 'moon' && <path d="M4-9a10 10 0 1 0 5 15a8 8 0 1 1-5-15z" fill="#3B4FA0" />}
              {lb === 'heart' && <path d="M0 8C-12 0-7-10 0-4C7-10 12 0 0 8Z" fill="#FF7FA8" />}
            </g>
            <text x="112" y="85" textAnchor="middle" fontFamily="Poppins, sans-serif" fontWeight="700" fontSize="9" fill={INK}>{lb === 'sun' ? 'MORNING' : lb === 'moon' ? 'BEDTIME' : 'WITH LOVE'}</text>
            <text x="112" y="97" textAnchor="middle" fontSize="7" fill="#5d5348">{pills.length} vitamins</text>
          </g>
        )}
      </g>
    );
  },
  icon: (slot, o) => {
    if (slot === 'bottle') return <g><rect x="-8" y="-17" width="16" height="7" rx="2" fill={o.id === 'white' ? '#2F8F46' : '#F4F4F0'} {...thin} /><rect x="-12" y="-11" width="24" height="28" rx="5" fill={o.color} {...ST} /></g>;
    if (slot === 'pills') return <g><Pill c={o.color} c2={o.color2 ?? '#fff'} x={-6} y={-4} s={1.2} /><Pill c={o.color} c2={o.color2 ?? '#fff'} x={7} y={7} k={1} s={1.2} /></g>;
    return <g><rect x="-16" y="-11" width="32" height="22" rx="4" fill="#FFFDF6" {...ST} />{o.id === 'sun' && <circle r="6" fill="#FFC93C" />}{o.id === 'moon' && <path d="M3-7a8 8 0 1 0 4 12a6 6 0 1 1-4-12z" fill="#3B4FA0" />}{o.id === 'heart' && <path d="M0 7C-10 0-6-9 0-4C6-9 10 0 0 7Z" fill="#FF7FA8" />}</g>;
  },
};

/* ---------- library: the bookshelf ---------- */

const SECTIONS = ['dino', 'space', 'cook', 'art', 'animals', 'sea'];
const SHORT: Record<string, string> = { dino: 'DINOS', space: 'SPACE', cook: 'COOKING', art: 'ART', animals: 'ANIMALS', sea: 'SEA' };

const Library: ShopArt = {
  item: (b) => {
    const books = b.shelf ?? [];
    const st = first(b, 'sticker');
    return (
      <g>
        <rect x="14" y="20" width="172" height="166" rx="6" fill="#8B5A2B" {...ST} />
        <rect x="22" y="28" width="156" height="150" fill="#F3E7D3" />
        {SECTIONS.map((id, i) => {
          const cx = 22 + (i % 3) * 52;
          const cy = 28 + Math.floor(i / 3) * 75;
          const n = books.filter((x) => x === id).length;
          const c = col('Library', 'shelf', id);
          return (
            <g key={id}>
              <rect x={cx + 4} y={cy + 4} width="44" height="13" rx="3" fill={c} />
              <text x={cx + 26} y={cy + 13.5} textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#fff" fontFamily="Nunito, sans-serif">{SHORT[id]}</text>
              {Array.from({ length: n }, (_, k) => <g key={k}><rect x={cx + 6 + k * 10} y={cy + 30 + (k % 2) * 3} width="9" height={38 - (k % 2) * 3} rx="1.5" fill={c} {...thin} /><path d={`M${cx + 6 + k * 10} ${cy + 40}h9`} stroke={col('Library', 'shelf', id, 'color2')} strokeWidth="2" /></g>)}
              {n === 0 && <rect x={cx + 6} y={cy + 30} width="38" height="38" rx="3" fill="none" stroke="rgba(43,33,24,.18)" strokeDasharray="4 4" />}
              <rect x={cx} y={cy + 68} width="52" height="7" fill="#8B5A2B" />
            </g>
          );
        })}
        <path d="M74 28v150M126 28v150" stroke="#8B5A2B" strokeWidth="4" />
        {st && <Badge kind={st} c={col('Library', 'sticker', st)} x={170} y={22} s={1.5} />}
      </g>
    );
  },
  icon: (slot, o) => (slot === 'shelf'
    ? <g><rect x="-11" y="-16" width="9" height="30" rx="1.5" fill={o.color} {...thin} /><rect x="0" y="-12" width="9" height="26" rx="1.5" fill={o.color} {...thin} /><rect x="-16" y="14" width="32" height="4" fill="#8B5A2B" /><path d="M-11-8h9M0-4h9" stroke={o.color2} strokeWidth="2" /></g>
    : <Badge kind={o.id} c={o.color} s={1.4} />),
};

export const PEOPLE_ART: Record<string, ShopArt> = { Pets, Barber, Tailor, Pharmacy, Library };
