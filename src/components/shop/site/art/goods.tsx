import { ST, thin, INK, col, dark, light, ghost, first, star, Bow, Badge, Pat, Swatch, type ShopArt } from './common';

/* ---------- flowers: a wrapped bouquet ---------- */

export function Bloom({ id, x, y, s = 1 }: { id: string; x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {id === 'rose' && (<><circle r="10" fill="#D7263D" {...thin} /><path d="M0 0a4 4 0 1 1 4-4M-6 2a7 7 0 0 0 12 0" stroke="#8E1020" strokeWidth="1.6" fill="none" /></>)}
      {id === 'tulip' && <path d="M-9-8l4 5 5-7 5 7 4-5v8a9 9 0 0 1-18 0z" fill="#FF7FA8" {...thin} />}
      {id === 'sun' && (<>{Array.from({ length: 10 }, (_, i) => <ellipse key={i} cx="0" cy="-9" rx="3.6" ry="6" fill="#FFC93C" stroke="#D99A00" strokeWidth=".8" transform={`rotate(${i * 36})`} />)}<circle r="6" fill="#6B3A1E" /></>)}
      {id === 'daisy' && (<>{Array.from({ length: 8 }, (_, i) => <ellipse key={i} cx="0" cy="-7" rx="3" ry="5.5" fill="#fff" stroke="#C9CED3" strokeWidth=".8" transform={`rotate(${i * 45})`} />)}<circle r="4" fill="#FFC93C" /></>)}
      {id === 'lav' && [0, 1, 2, 3, 4].map((i) => <ellipse key={i} cx={i % 2 ? 2 : -2} cy={-10 + i * 5} rx="3.2" ry="3.6" fill={i % 2 ? '#9B7ED9' : '#7A5CC0'} />)}
      {id === 'bell' && [[-6, 0], [0, 5], [6, -1]].map(([bx, by], i) => <path key={i} d={`M${bx - 4} ${by}q0-7 4-7t4 7l1 2h-10z`} fill="#5B8DEF" stroke="#3B6FD0" strokeWidth=".8" />)}
    </g>
  );
}

const STEM_AT = [[100, 50], [78, 58], [122, 58], [62, 74], [138, 74], [90, 72], [110, 72], [100, 34], [80, 40]];

const Flowers: ShopArt = {
  item: (b, { uid }) => {
    const stems = b.stems ?? [];
    const w = first(b, 'wrap');
    const rb = first(b, 'ribbon');
    const wc = w ? col('Flowers', 'wrap', w) : '';
    return (
      <g>
        <defs>{w && <Pat id={uid + 'w'} kind={w === 'dots' ? 'dots' : 'plain'} bg={wc} fg="#E0508A" size={16} />}</defs>
        <ellipse cx="100" cy="190" rx="30" ry="5" fill="rgba(0,0,0,.08)" />
        {stems.map((_, i) => <path key={'s' + i} d={`M100 176Q${100 + (STEM_AT[i % 9][0] - 100) * 0.3} 130 ${STEM_AT[i % 9][0]} ${STEM_AT[i % 9][1] + 6}`} stroke="#3E8A2E" strokeWidth="3" fill="none" />)}
        {stems.map((_, i) => <g key={'l' + i}>{i % 3 === 0 && <path d={`M${(STEM_AT[i % 9][0] + 100) / 2} 120q-10-4-14 4q10 2 14-4z`} fill="#5AAE45" />}</g>)}
        {stems.map((id, i) => <Bloom key={'b' + i} id={id} x={STEM_AT[i % 9][0]} y={STEM_AT[i % 9][1]} s={1.45} />)}
        {!w ? <path d="M48 96h104l-40 92H88z" {...ghost} /> : (
          <g>
            <path d="M44 92l24 6 32-6 32 6 24-6-42 96H86z" fill={`url(#${uid}w)`} {...ST} />
            <path d="M68 98l32 90M132 98l-32 90" stroke={dark(wc, 0.12)} strokeWidth="1.5" opacity=".7" />
          </g>
        )}
        {rb && <Bow x={100} y={146} c={col('Flowers', 'ribbon', rb)} s={1.1} />}
      </g>
    );
  },
  icon: (slot, o) => {
    if (slot === 'stems') return <g><path d="M0 4v14" stroke="#3E8A2E" strokeWidth="3" /><Bloom id={o.id} x={0} y={-2} s={1.5} /></g>;
    if (slot === 'ribbon') return <Bow x={0} y={-2} c={o.color} s={0.75} />;
    return <g><path d="M-16-10l8 2 8-2 8 2 8-2-10 26h-12z" fill={o.color} {...ST} />{o.id === 'dots' && <><circle cx="-6" cy="-2" r="2.4" fill="#E0508A" /><circle cx="5" cy="4" r="2.4" fill="#E0508A" /></>}</g>;
  },
};

/* ---------- toys: a present ---------- */

export function Toy({ id, x, y, s = 1 }: { id: string; x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {id === 'teddy' && (<><circle cx="-11" cy="-13" r="6" fill="#B9803E" {...thin} /><circle cx="11" cy="-13" r="6" fill="#B9803E" {...thin} /><ellipse cy="10" rx="14" ry="13" fill="#B9803E" {...thin} /><circle cy="-6" r="12" fill="#B9803E" {...thin} /><ellipse cy="-2" rx="5" ry="4" fill="#E8C49A" /><circle cx="-4" cy="-8" r="1.6" fill={INK} /><circle cx="4" cy="-8" r="1.6" fill={INK} /><circle cy="-3" r="1.6" fill={INK} /></>)}
      {id === 'train' && (<><rect x="-20" y="-8" width="30" height="16" rx="2" fill="#D7263D" {...thin} /><rect x="2" y="-20" width="16" height="28" rx="2" fill="#D7263D" {...thin} /><rect x="6" y="-16" width="8" height="8" fill="#BFE3F2" /><rect x="-16" y="-16" width="6" height="8" fill="#2B2118" /><circle cx="-12" cy="10" r="5" fill="#2B2118" /><circle cx="10" cy="10" r="5" fill="#2B2118" /></>)}
      {id === 'ball' && (<><circle r="16" fill="#3B6FB6" {...thin} /><path d="M-16 0a16 16 0 0 0 32 0z" fill="#FFC93C" /><path d="M-15-5h30" stroke="#fff" strokeWidth="4" /><circle r="16" fill="none" {...thin} /></>)}
      {id === 'robot' && (<><path d="M0-24v-6" stroke={INK} strokeWidth="2" /><circle cy="-31" r="3" fill="#E63B2E" /><rect x="-13" y="-24" width="26" height="18" rx="4" fill="#9AA4B2" {...thin} /><circle cx="-5" cy="-15" r="3" fill="#5BC0EB" /><circle cx="5" cy="-15" r="3" fill="#5BC0EB" /><rect x="-15" y="-4" width="30" height="22" rx="4" fill="#B9C2CC" {...thin} /><rect x="-6" y="2" width="12" height="8" rx="2" fill="#FFC93C" /></>)}
      {id === 'rocket' && (<><path d="M0-28q12 12 10 34h-20q-2-22 10-34z" fill="#fff" {...thin} /><path d="M-10 0l-8 12h8zM10 0l8 12h-8z" fill="#E63B2E" {...thin} /><circle cy="-8" r="4.5" fill="#5BC0EB" {...thin} /><path d="M-6 8l6 10 6-10z" fill="#FFB52E" /></>)}
      {id === 'duck' && (<><ellipse cx="2" cy="6" rx="17" ry="11" fill="#FFD24A" {...thin} /><circle cx="-8" cy="-8" r="9" fill="#FFD24A" {...thin} /><path d="M-17-8l-8 2 8 3z" fill="#F08A24" {...thin} /><circle cx="-10" cy="-10" r="1.6" fill={INK} /><path d="M4 2q8 4 12-2" stroke="#E8B420" strokeWidth="2" fill="none" /></>)}
    </g>
  );
}

const PAPER_PAT: Record<string, 'stripes' | 'stars' | 'dots' | 'plain' | 'diag'> = { red: 'diag', blue: 'stars', green: 'dots', gold: 'plain', purple: 'dots' };

const Toys: ShopArt = {
  item: (b, { uid }) => {
    const toy = first(b, 'toy');
    const p = first(b, 'paper');
    const bow = first(b, 'bow');
    const tag = first(b, 'tag');
    const pc = p ? col('Toys', 'paper', p) : '';
    return (
      <g>
        <defs>{p && <Pat id={uid + 'p'} kind={PAPER_PAT[p] ?? 'plain'} bg={pc} fg={col('Toys', 'paper', p, 'color2')} size={18} />}</defs>
        <ellipse cx="100" cy="182" rx="70" ry="8" fill="rgba(0,0,0,.08)" />
        {!p && toy && <Toy id={toy} x={100} y={92} s={1.9} />}
        {!p ? (
          <g>
            <path d="M48 110h104v68H48z" fill="#D9B07A" {...ST} />
            <path d="M48 110l-10-14h40l8 14M152 110l10-14h-40l-8 14" fill="#C99A62" {...ST} />
            {!toy && <text x="100" y="150" textAnchor="middle" fontSize="12" fontWeight="800" fill="#7A5A30">put a toy in</text>}
          </g>
        ) : (
          <g>
            <rect x="46" y="96" width="108" height="82" rx="4" fill={`url(#${uid}p)`} {...ST} />
            <rect x="40" y="84" width="120" height="20" rx="4" fill={`url(#${uid}p)`} {...ST} />
            <path d="M40 104h120" stroke={dark(pc, 0.25)} strokeWidth="2" />
          </g>
        )}
        {bow && p && (
          <g>
            <rect x="93" y="84" width="14" height="94" fill={col('Toys', 'bow', bow)} {...thin} />
            <rect x="40" y="132" width="120" height="12" fill={col('Toys', 'bow', bow)} {...thin} />
          </g>
        )}
        {bow && <Bow x={100} y={p ? 80 : 112} c={col('Toys', 'bow', bow)} s={1.5} />}
        {tag && (
          <g>
            <path d={`M108 ${p ? 84 : 116}q18 10 28 22`} stroke={INK} strokeWidth="1.5" fill="none" />
            <g transform={`translate(144 ${p ? 112 : 142}) rotate(14)`}>
              <path d="M-12-14h20l8 8v20h-28z" fill="#FFFDF4" {...ST} />
              <Badge kind={tag} c={col('Toys', 'tag', tag)} y={2} s={0.9} />
            </g>
          </g>
        )}
      </g>
    );
  },
  icon: (slot, o) => {
    if (slot === 'toy') return <Toy id={o.id} x={0} y={2} s={0.95} />;
    if (slot === 'bow') return <Bow x={0} y={-2} c={o.color} s={0.75} />;
    if (slot === 'tag') return <g><path d="M-12-14h20l8 8v20h-28z" fill="#FFFDF4" {...ST} /><Badge kind={o.id} c={o.color} y={2} s={0.9} /></g>;
    return <Swatch c={o.color} c2={o.color2} kind={o.id === 'gold' ? undefined : o.id === 'red' ? 'stripes' : 'dots'} />;
  },
};

/* ---------- books: a stack in a bag ---------- */

function BookSide({ c, c2, x, y, w, i }: { c: string; c2: string; x: number; y: number; w: number; i: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-w / 2} y="-9" width={w} height="18" rx="3" fill={c} {...ST} />
      <rect x={w / 2 - 10} y="-7" width="7" height="14" fill="#FFFBF0" />
      <path d={`M${-w / 2 + 12} -9v18M${-w / 2 + 18} -9v18`} stroke={c2} strokeWidth="2" opacity=".85" />
      <rect x={-w / 4} y="-3" width={w / 3 + (i % 3) * 6} height="6" rx="2" fill={c2} opacity=".9" />
    </g>
  );
}

const Books: ShopArt = {
  item: (b) => {
    const books = b.books ?? [];
    const bag = first(b, 'bag');
    const mark = first(b, 'mark');
    const topY = 166 - (books.length - 1) * 19;
    return (
      <g>
        <ellipse cx="100" cy="186" rx="80" ry="7" fill="rgba(0,0,0,.08)" />
        {bag && (
          <g>
            <path d="M38 116h124l-6 70H44z" fill={bag === 'paper' ? '#C9A27A' : bag === 'tote' ? '#F3EAD7' : '#E63B2E'} {...ST} />
            {bag === 'tote' && <path d="M60 116q0-34 40-34t40 34" stroke="#2E5FB8" strokeWidth="6" fill="none" />}
            {bag === 'gift' && <path d="M38 140h124" stroke="#FFD24A" strokeWidth="6" />}
          </g>
        )}
        {!books.length && <rect x="40" y="148" width="120" height="30" rx="4" {...ghost} />}
        {books.map((id, i) => <BookSide key={i} c={col('Books', 'books', id)} c2={col('Books', 'books', id, 'color2')} x={100 + ((i * 37) % 17) - 8} y={166 - i * 19} w={116 - (i % 3) * 10} i={i} />)}
        {mark && books.length > 0 && (
          <g transform={`translate(${70} ${topY - 10})`}>
            <path d="M0 0v-26h12v26l-6-6z" fill={col('Books', 'mark', mark)} {...thin} />
            {mark === 'star' && <path d={star(6, -18, 5, 2.2)} fill="#fff" />}
            {mark === 'cat' && <path d="M2-22l2-4 2 3h0l2-3 2 4v5h-8z" fill="#fff" />}
            {mark === 'rocket' && <path d="M6-26q4 4 3 10h-6q-1-6 3-10z" fill="#fff" />}
          </g>
        )}
        {bag && (
          <g>
            <path d="M41 152h118l-3 34H44z" fill={bag === 'paper' ? '#B88E62' : bag === 'tote' ? '#EADFC6' : '#C42F20'} {...ST} />
            <text x="100" y="174" textAnchor="middle" fontFamily="Georgia, serif" fontStyle="italic" fontSize="13" fill={bag === 'gift' ? '#FFD24A' : '#1F4E79'}>Dog-Ear Books</text>
          </g>
        )}
      </g>
    );
  },
  icon: (slot, o) => {
    if (slot === 'books') return <g><rect x="-10" y="-16" width="20" height="32" rx="2" fill={o.color} {...ST} /><rect x="-6" y="-10" width="12" height="5" fill={o.color2} /><path d="M-10-16v32" stroke={dark(o.color, 0.3)} strokeWidth="4" /></g>;
    if (slot === 'mark') return <g><path d="M-6 14v-30h12v30l-6-6z" fill={o.color} {...ST} /></g>;
    return <g><path d="M-14-6h28l-2 20h-24z" fill={o.id === 'paper' ? '#C9A27A' : o.id === 'tote' ? '#F3EAD7' : '#E63B2E'} {...ST} />{o.id === 'tote' && <path d="M-8-6q0-10 8-10t8 10" stroke="#2E5FB8" strokeWidth="3" fill="none" />}{o.id === 'gift' && <Bow x={0} y={-8} c="#FFD24A" s={0.45} />}</g>;
  },
};

/* ---------- music: records in a crate ---------- */

function Sleeve({ c, c2, x, y, s = 1, id }: { c: string; c2: string; x: number; y: number; s?: number; id: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle cx="12" cy="-2" r="20" fill="#1A1A1A" />
      <circle cx="12" cy="-2" r="6" fill={c2} />
      <rect x="-22" y="-24" width="44" height="44" rx="2" fill={c} {...thin} />
      {id === 'rock' && <path d="M-8 6l6-14 2 8 8-12" stroke={c2} strokeWidth="3" fill="none" />}
      {id === 'jazz' && <><circle cx="-4" cy="2" r="8" fill="none" stroke={c2} strokeWidth="2.5" /><path d="M4 2v-14l6 3" stroke={c2} strokeWidth="2.5" fill="none" /></>}
      {id === 'classic' && <path d="M-12 8h24M-12 2h24M-12-4h24" stroke={c2} strokeWidth="1.6" />}
      {id === 'pop' && <path d={star(0, -2, 11, 5)} fill={c2} />}
      {id === 'reggae' && <><rect x="-22" y="-10" width="44" height="6" fill="#FFD24A" /><rect x="-22" y="-4" width="44" height="6" fill="#E63B2E" /></>}
      {id === 'disco' && <><circle cy="-2" r="10" fill={c2} /><path d="M-10-2h20M0-12v20" stroke={c} strokeWidth="1" /></>}
    </g>
  );
}

const Music: ShopArt = {
  item: (b) => {
    const cr = first(b, 'crate');
    const rec = b.records ?? [];
    const ex = first(b, 'extra');
    const cc = cr ? col('Music', 'crate', cr) : '';
    return (
      <g>
        <ellipse cx="100" cy="186" rx="80" ry="7" fill="rgba(0,0,0,.1)" />
        {rec.map((id, i) => <Sleeve key={i} id={id} c={col('Music', 'records', id)} c2={col('Music', 'records', id, 'color2')} x={52 + i * 13} y={104 - (i % 2) * 6} s={1.1} />)}
        {!cr ? <rect x="30" y="112" width="140" height="70" rx="6" {...ghost} /> : (
          <g>
            <rect x="30" y="112" width="140" height="70" rx="6" fill={cc} {...ST} />
            <path d="M30 135h140M30 158h140" stroke={dark(cc, 0.25)} strokeWidth="3" />
            <rect x="80" y="120" width="40" height="10" rx="5" fill={dark(cc, 0.35)} />
            <text x="100" y="152" textAnchor="middle" fontFamily="'Bagel Fat One', Fredoka, sans-serif" fontSize="13" fill="#fff">VINYL GROVE</text>
          </g>
        )}
        {ex === 'poster' && <g transform="translate(170 150) rotate(-20)"><rect x="-6" y="-30" width="12" height="44" rx="6" fill="#FFC93C" {...ST} /><path d="M-6-20h12" stroke="#E63B2E" strokeWidth="3" /></g>}
        {ex === 'badge' && <g transform="translate(172 104)"><circle r="12" fill="#E63B2E" {...ST} /><path d={star(0, 0, 7, 3)} fill="#fff" /></g>}
        {ex === 'sticker' && <g transform="translate(170 104) rotate(12)"><rect x="-13" y="-10" width="26" height="20" rx="5" fill="#5BC0EB" {...ST} /><path d="M-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0" fill="#1A1A1A" /></g>}
      </g>
    );
  },
  icon: (slot, o) => {
    if (slot === 'records') return <Sleeve id={o.id} c={o.color} c2={o.color2 ?? '#fff'} x={-4} y={2} s={0.62} />;
    if (slot === 'crate') return <g><rect x="-16" y="-10" width="32" height="24" rx="3" fill={o.color} {...ST} /><path d="M-16 0h32" stroke={o.color2} strokeWidth="2.5" /></g>;
    if (o.id === 'poster') return <g transform="rotate(-20)"><rect x="-6" y="-16" width="12" height="32" rx="6" fill="#FFC93C" {...ST} /></g>;
    if (o.id === 'badge') return <g><circle r="13" fill="#E63B2E" {...ST} /><path d={star(0, 0, 8, 3.5)} fill="#fff" /></g>;
    return <g><rect x="-14" y="-10" width="28" height="20" rx="5" fill="#5BC0EB" {...ST} /><circle r="6" fill="#1A1A1A" /></g>;
  },
};

/* ---------- bikes: side view ---------- */

function Wheel({ x, y, kind, r = 30 }: { x: number; y: number; kind?: string; r?: number }) {
  const k = kind ?? 'none';
  const n = k === 'thin' ? 16 : 8;
  return (
    <g transform={`translate(${x} ${y})`}>
      {k === 'none' ? <circle r={r} {...ghost} /> : (
        <>
          <circle r={r} fill="none" stroke="#2B2118" strokeWidth={k === 'chunky' ? 9 : 5} />
          {k === 'chunky' && <circle r={r + 4} fill="none" stroke="#2B2118" strokeWidth="2" strokeDasharray="3 4" />}
          <circle r={r - (k === 'chunky' ? 5 : 3)} fill="none" stroke="#C9CED3" strokeWidth="1.5" />
          {Array.from({ length: n }, (_, i) => <path key={i} d={`M0 0L${Math.cos((i * Math.PI * 2) / n) * (r - 3)} ${Math.sin((i * Math.PI * 2) / n) * (r - 3)}`} stroke={k === 'rainbow' ? ['#FF6FA8', '#FFC93C', '#7BD394', '#5BC0EB'][i % 4] : '#8A8F98'} strokeWidth={k === 'rainbow' ? 2.4 : 1.2} />)}
          <circle r="4" fill="#5A5F68" />
        </>
      )}
    </g>
  );
}

const Bikes: ShopArt = {
  item: (b) => {
    const fr = first(b, 'frame');
    const wh = first(b, 'wheels');
    const bell = first(b, 'bell');
    const bas = first(b, 'basket');
    const ex = b.extras ?? [];
    const fc = fr ? col('Bikes', 'frame', fr) : 'rgba(43,33,24,.3)';
    const frame = 'M50 140L84 96H138L100 140ZM100 140L80 82M138 96L148 140M138 96L134 74';
    return (
      <g>
        <ellipse cx="100" cy="176" rx="86" ry="6" fill="rgba(0,0,0,.08)" />
        <Wheel x={50} y={140} kind={wh} />
        <Wheel x={150} y={140} kind={wh} />
        <path d={frame} fill="none" stroke={fc} strokeWidth="7" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={fr ? undefined : '8 6'} />
        {fr && <path d={frame} fill="none" stroke={dark(fc, 0.3)} strokeWidth="1.2" strokeLinejoin="round" opacity=".5" />}
        <path d="M66 78h26" stroke="#2B2118" strokeWidth="7" strokeLinecap="round" />
        <path d="M126 74h16q6 0 8-6" stroke="#2B2118" strokeWidth="5" strokeLinecap="round" fill="none" />
        <circle cx="100" cy="140" r="8" fill="#5A5F68" {...thin} />
        {ex.includes('flag') && <g><path d="M66 80V32" stroke="#5A5F68" strokeWidth="2.5" /><path d="M66 32l22 8-22 8z" fill="#F08A24" {...thin} /></g>}
        {ex.includes('streamers') && <g>{['#FF6FA8', '#5BC0EB', '#FFC93C'].map((c, i) => <path key={c} d={`M150 68q${8 + i * 3} ${6 + i * 4} ${4 + i * 6} ${16 + i * 4}`} stroke={c} strokeWidth="2.5" fill="none" />)}</g>}
        {bell && (bell === 'horn'
          ? <g><path d="M134 72l-10-6v12z" fill="#FFC93C" {...thin} /><circle cx="122" cy="72" r="6" fill="#E63B2E" {...thin} /></g>
          : <g><path d="M128 70a6 6 0 0 1 12 0z" fill={col('Bikes', 'bell', bell)} {...thin} /><circle cx="134" cy="64" r="1.8" fill={INK} /></g>)}
        {ex.includes('lamp') && <g><path d="M152 86h10l4-6v14l-4-6" fill="#C9CED3" {...thin} /><path d="M168 80l14-6M168 87h16M168 94l14 6" stroke="#FFE066" strokeWidth="2.5" strokeLinecap="round" /></g>}
        {bas && (
          <g>
            <path d="M140 80h34l-4 28h-26z" fill={col('Bikes', 'basket', bas)} {...ST} />
            {bas === 'wicker' && <path d="M142 88h30M143 96h28M144 104h26M150 80v28M158 80v28M166 80v28" stroke={col('Bikes', 'basket', bas, 'color2')} strokeWidth="1.4" />}
            {bas === 'wire' && <path d="M146 80l2 28M154 80v28M162 80v28M170 80l-2 28M141 92h32" stroke="#5A5F68" strokeWidth="1.2" />}
            {bas === 'flower' && <><circle cx="150" cy="80" r="5" fill="#FF7FA8" /><circle cx="162" cy="78" r="5" fill="#FFC93C" /><circle cx="157" cy="94" r="4" fill="#FF7FA8" /></>}
          </g>
        )}
      </g>
    );
  },
  icon: (slot, o) => {
    if (slot === 'frame') return <path d="M-14 8l10-14h16l-10 14zM2 8l-6-18M12-6l3 14" stroke={o.color} strokeWidth="5" fill="none" strokeLinejoin="round" strokeLinecap="round" />;
    if (slot === 'wheels') return <Wheel x={0} y={0} kind={o.id} r={14} />;
    if (slot === 'bell') return o.id === 'horn' ? <g><path d="M12 0l-12-8v16z" fill="#FFC93C" {...ST} /><circle cx="-6" r="8" fill="#E63B2E" {...ST} /></g> : <g><path d="M-12 6a12 12 0 0 1 24 0z" fill={o.color} {...ST} /><circle cy="-8" r="2.4" fill={INK} /></g>;
    if (slot === 'basket') return <g><path d="M-15-10h30l-4 24h-22z" fill={o.color} {...ST} />{o.id === 'flower' && <circle cx="-4" cy="-10" r="4" fill="#FF7FA8" />}{o.id === 'wicker' && <path d="M-13-2h26M-12 6h24" stroke={o.color2} strokeWidth="1.5" />}</g>;
    if (o.id === 'lamp') return <g><path d="M-10-6h8l4-6v24l-4-6h-8z" fill="#C9CED3" {...ST} /><path d="M6-8l8-4M6 0h10M6 8l8 4" stroke="#E0B030" strokeWidth="2.5" /></g>;
    if (o.id === 'flag') return <g><path d="M-8 16V-16" stroke="#5A5F68" strokeWidth="3" /><path d="M-8-16l20 8-20 8z" fill="#F08A24" {...ST} /></g>;
    return <g>{['#FF6FA8', '#5BC0EB', '#FFC93C'].map((c, i) => <path key={c} d={`M-10 ${-12 + i * 2}q${10 + i * 3} ${8 + i * 4} ${8 + i * 6} ${22}`} stroke={c} strokeWidth="3.5" fill="none" strokeLinecap="round" />)}</g>;
  },
};

/* ---------- shoes: a pair in a box ---------- */

export function Shoe({ type, c, laces, x, y, s = 1, flip = false }: { type: string; c: string; laces?: string; x: number; y: number; s?: number; flip?: boolean }) {
  const lc = laces ? col('Shoes', 'laces', laces) : '';
  const lc2 = laces === 'rainbow' ? '#5BC0EB' : lc;
  const sole = type === 'welly' ? dark(c, 0.35) : type === 'party' ? dark(c, 0.4) : '#FFFFFF';
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      {type === 'trainer' && <path d="M-34 10v-16q14-2 22-14h14q4 10 18 12q14 4 14 18z" fill={c} {...ST} />}
      {type === 'boot' && <path d="M-30 10v-48h26v26q22 2 32 12q6 4 6 10z" fill={c} {...ST} />}
      {type === 'sandal' && <><path d="M-34 10q0-6 6-6h54q8 0 8 6z" fill={c} {...ST} /><path d="M-20 4q8-16 24-12M0 4q8-12 18-6" stroke={c} strokeWidth="6" fill="none" strokeLinecap="round" /><path d="M-20 4q8-16 24-12M0 4q8-12 18-6" stroke={INK} strokeWidth="1" fill="none" opacity=".4" /></>}
      {type === 'party' && <><path d="M-30 10q0-14 18-18h22q20 4 24 18z" fill={c} {...ST} /><path d="M-30 10l-4 14h6l4-14" fill={dark(c, 0.3)} /><circle cx="2" cy="-6" r="4" fill="#FFD24A" {...thin} /></>}
      {type === 'welly' && <><path d="M-30 10v-52h28v32q24 4 32 20z" fill={c} {...ST} /><path d="M-30-34h28" stroke={light(c, 0.4)} strokeWidth="4" /></>}
      {type !== 'sandal' && <path d={type === 'trainer' ? 'M-36 10h70v6h-70z' : 'M-32 10h68v6h-68z'} fill={sole} {...thin} />}
      {lc && (type === 'trainer' || type === 'boot') && (
        <g>
          {(type === 'trainer' ? [[-10, -12], [-4, -6], [2, -2]] : [[-24, -30], [-24, -20], [-24, -10], [-14, -2]]).map(([lx, ly], i) => <path key={i} d={`M${lx - 4} ${ly - 3}l8 6M${lx + 4} ${ly - 3}l-8 6`} stroke={i % 2 ? lc2 : lc} strokeWidth="2.6" strokeLinecap="round" />)}
          {type === 'trainer' && <path d="M-12-16q-8-6-4-12q6 2 4 12q8-8 12-4q-4 6-12 4" stroke={lc} strokeWidth="2" fill="none" />}
        </g>
      )}
    </g>
  );
}

const Shoes: ShopArt = {
  item: (b) => {
    const type = first(b, 'type');
    const c = first(b, 'colour') ? col('Shoes', 'colour', first(b, 'colour')) : '#D8D2C8';
    const box = first(b, 'box');
    const bc = box ? col('Shoes', 'box', box) : '';
    const b2 = box ? col('Shoes', 'box', box, 'color2') : '';
    return (
      <g>
        <ellipse cx="100" cy="186" rx="86" ry="7" fill="rgba(0,0,0,.08)" />
        {box && <path d="M30 120l12-58h116l12 58z" fill={b2} {...ST} />}
        {box && <path d="M38 118h124l-4-6H42z" fill="#FFFFFF" opacity=".9" />}
        {box && <path d="M40 120q20-14 40-2q20-14 40 0q20-14 40 2" fill="#FFF6E8" {...thin} />}
        {!type ? <rect x="50" y="110" width="100" height="40" rx="12" {...ghost} /> : (
          <g>
            <Shoe type={type} c={c} laces={first(b, 'laces')} x={86} y={136} s={1.2} />
            <Shoe type={type} c={c} laces={first(b, 'laces')} x={124} y={146} s={1.2} />
          </g>
        )}
        {box && (
          <g>
            <path d="M24 134h152l-8 48H32z" fill={bc} {...ST} />
            <rect x="74" y="146" width="52" height="22" rx="4" fill="#FFFDF4" {...thin} />
            <text x="100" y="161" textAnchor="middle" fontFamily="Poppins, sans-serif" fontWeight="700" fontSize="9" fill="#3A3FB0">SOLE MATES</text>
          </g>
        )}
      </g>
    );
  },
  icon: (slot, o) => {
    if (slot === 'type') return <Shoe type={o.id} c="#8A8F98" x={2} y={4} s={0.48} />;
    if (slot === 'colour') return <Shoe type="trainer" c={o.color} x={2} y={4} s={0.48} />;
    if (slot === 'laces') return <g>{[-8, 0, 8].map((y, i) => <path key={y} d={`M-12 ${y - 4}l24 8`} stroke={o.id === 'rainbow' ? ['#FF6FA8', '#FFC93C', '#5BC0EB'][i] : o.color} strokeWidth="4.5" strokeLinecap="round" />)}{[-8, 0, 8].map((y) => <path key={'o' + y} d={`M-12 ${y - 4}l24 8`} stroke={INK} strokeWidth="1" opacity=".3" />)}</g>;
    return <g><path d="M-16-2h32l-3 16h-26z" fill={o.color} {...ST} /><path d="M-14-12h28l2 10h-32z" fill={o.color2} {...ST} /></g>;
  },
};

export const GOODS_ART: Record<string, ShopArt> = { Flowers, Toys, Books, Music, Bikes, Shoes };
