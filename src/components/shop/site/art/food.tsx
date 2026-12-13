import { ST, thin, INK, col, dark, light, mix, ghost, first, heart, star, spots, type ShopArt } from './common';

/* ---------- bakery: a cake ---------- */

function Topping({ id, x, y, s = 1, k = 0 }: { id: string; x: number; y: number; s?: number; k?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {id === 'cherry' && (<><path d="M0-4q2-10 8-12" fill="none" stroke="#3E7A2A" strokeWidth="2" strokeLinecap="round" /><circle r="6.5" fill="#D7263D" {...thin} /><circle cx="-2" cy="-2" r="1.8" fill="#fff" opacity=".7" /></>)}
      {id === 'berry' && (<><path d="M-7-3q7-5 14 0q-2 10-7 13q-5-3-7-13z" fill="#E8414E" {...thin} /><path d="M-5-4l3-4 2 3 2-3 3 4z" fill="#3E9B3A" /><circle cx="-2" cy="2" r=".9" fill="#FFE07A" /><circle cx="2" cy="4" r=".9" fill="#FFE07A" /></>)}
      {id === 'blue' && (<><circle r="5" fill="#4357B0" {...thin} /><path d="M-1.5-1.5l3 3M1.5-1.5l-3 3" stroke="#2A3880" strokeWidth="1" /></>)}
      {id === 'sprinkle' && [0, 1, 2, 3].map((i) => <rect key={i} x="-4" y="-1.3" width="8" height="2.6" rx="1.3" fill={['#FF6FA8', '#5BC0EB', '#FFD24A', '#7BD394'][(i + k) % 4]} transform={`translate(${[-5, 4, -1, 6][i]} ${[-2, -4, 4, 3][i]}) rotate(${[30, -40, 80, 10][i] + k * 20})`} />)}
      {id === 'chip' && <path d="M0-6q3 4 5 7a5 4 0 0 1-10 0q2-3 5-7z" fill="#3E2416" {...thin} />}
    </g>
  );
}

const TOP_SPOTS: [number, number][] = [[72, 100], [128, 100], [100, 108], [86, 92], [114, 92], [60, 92], [140, 92], [100, 96]];

const Bakery: ShopArt = {
  item: (b) => {
    const sp = first(b, 'sponge');
    const fr = first(b, 'frosting');
    const c = sp ? col('Bakery', 'sponge', sp) : '';
    const f = fr ? col('Bakery', 'frosting', fr) : '';
    const candles = b.candles?.length ?? 0;
    return (
      <g>
        <ellipse cx="100" cy="172" rx="86" ry="14" fill="#E9EEF3" {...ST} />
        <ellipse cx="100" cy="169" rx="70" ry="9" fill="#fff" opacity=".7" />
        {!sp ? <path d="M40 98v66q60 16 120 0V98" {...ghost} /> : (
          <g>
            <path d="M40 98v64q60 18 120 0V98z" fill={c} {...ST} />
            <path d="M41 122q59 16 118 0M41 144q59 16 118 0" stroke={f || light(c, 0.55)} strokeWidth="6" fill="none" />
            <path d="M41 122q59 16 118 0M41 144q59 16 118 0" stroke={INK} strokeWidth="1" fill="none" opacity=".25" />
          </g>
        )}
        {sp && <ellipse cx="100" cy="98" rx="60" ry="14" fill={f || light(c, 0.2)} {...ST} />}
        {sp && f && <path d="M40 98q0 14 6 14t6-8q2 14 8 14t6-10q4 10 10 10t6-8q4 14 10 14t8-10q4 8 10 8t6-12q4 10 10 10t6-8v-8" fill={f} {...ST} />}
        {sp && f && <ellipse cx="100" cy="98" rx="58" ry="12.5" fill={f} />}
        {(b.tops ?? []).map((id, i) => <Topping key={i} id={id} x={TOP_SPOTS[i % 8][0]} y={TOP_SPOTS[i % 8][1] - (i >= 8 ? 4 : 0)} k={i} />)}
        {Array.from({ length: candles }, (_, i) => {
          const x = 100 + (i - (candles - 1) / 2) * Math.min(14, 96 / Math.max(1, candles));
          const y = sp ? 92 - Math.abs(i - (candles - 1) / 2) * 1.2 : 150;
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              <rect x="-3" y="-24" width="6" height="24" rx="2" fill={['#7FB8F0', '#FF9EC4', '#FFD24A', '#9FE0C3'][i % 4]} {...thin} />
              <path d="M-3-18l6-3M-3-10l6-3" stroke="#fff" strokeWidth="1.5" />
              <path className="sg-flame" d="M0-38q5 6 4 10a4 4 0 0 1-8 0q-1-4 4-10z" fill="#FFB52E" />
              <path d="M0-33q2 3 1.5 5a1.5 1.5 0 0 1-3 0q0-2 1.5-5z" fill="#FFF3B0" />
            </g>
          );
        })}
      </g>
    );
  },
  icon: (slot, o) => {
    if (slot === 'sponge') return <g><path d="M-15-6v16q15 6 30 0V-6z" fill={o.color} {...ST} /><ellipse cy="-6" rx="15" ry="5" fill={light(o.color, 0.25)} {...ST} /><path d="M-14 2q14 5 28 0" stroke="#FFF6E0" strokeWidth="3" fill="none" /></g>;
    if (slot === 'frosting') return <g><path d="M-14 6q-4-14 6-18q6-6 12 0q10 2 8 18z" fill={o.color} {...ST} /><path d="M-9 0q9 4 18 0" stroke={o.color2} strokeWidth="2" fill="none" /></g>;
    if (slot === 'candles') return <g transform="translate(0 12)"><rect x="-4" y="-26" width="8" height="26" rx="2" fill="#7FB8F0" {...thin} /><path d="M-4-18l8-3M-4-9l8-3" stroke="#fff" strokeWidth="1.6" /><path d="M0-40q6 7 5 11a5 5 0 0 1-10 0q-1-4 5-11z" fill="#FFB52E" /></g>;
    return <Topping id={o.id} x={0} y={0} s={2} />;
  },
};

/* ---------- gelato: cone or cup, scoops, toppings ---------- */

function Scoop({ c, x, y, r = 28 }: { c: string; x: number; y: number; r?: number }) {
  const k = r / 28;
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <path d="M-28 4a28 26 0 0 1 56 0q-4 8-9 4q-5 9-10 3q-5 9-10 2q-5 8-10 1q-6 7-9-2q-6 4-8-8z" fill={c} {...ST} />
      <path d="M-16-14q8-8 18-8" stroke="#fff" strokeWidth="3.5" fill="none" strokeLinecap="round" opacity=".55" />
    </g>
  );
}

const Gelato: ShopArt = {
  item: (b) => {
    const h = first(b, 'holder');
    const cup = h === 'cup';
    const scoops = b.scoops ?? [];
    const baseY = cup ? 126 : 104;
    const topY = baseY - Math.max(0, scoops.length - 1) * 30 - 14;
    const tops = b.tops ?? [];
    return (
      <g>
        <ellipse cx="100" cy="188" rx="40" ry="6" fill="rgba(0,0,0,.08)" />
        {!h && <path d="M66 110h68l-34 76z" {...ghost} />}
        {h && !cup && (
          <g>
            <path d="M66 108h68l-34 78z" fill={col('Gelato', 'holder', h)} {...ST} />
            <path d="M74 120l40 28M86 112l38 26M70 134l32 22M126 120l-40 28M114 112l-38 26M130 134l-32 22" stroke={col('Gelato', 'holder', h, 'color2')} strokeWidth="2" />
            <path d="M64 104h72v8H64z" fill={dark(col('Gelato', 'holder', h), 0.08)} {...ST} />
          </g>
        )}
        {cup && (
          <g>
            <path d="M62 132h76l-10 52H72z" fill="#fff" {...ST} />
            <path d="M70 132l3 52M84 132l1 52M100 132v52M116 132l-1 52M130 132l-3 52" stroke="#F28DB2" strokeWidth="5" opacity=".8" />
            <path d="M58 126h84v8H58z" fill="#FCE3EC" {...ST} />
            <path d="M122 120l14-34" stroke="#F28DB2" strokeWidth="5" strokeLinecap="round" />
          </g>
        )}
        {scoops.map((id, i) => <Scoop key={i} c={col('Gelato', 'scoops', id)} x={100 + (i % 2 ? 3 : -2)} y={baseY - i * 30} r={cup ? 32 : 30} />)}
        {tops.includes('sauce') && scoops.length > 0 && <path d={`M76 ${topY + 2}q8-8 24-10q16 2 24 10q-2 10-6 6q-3 10-6 2q-4 8-8 0q-5 9-8-1q-6 6-8-3q-6 4-12-4z`} fill="#4A2610" opacity=".92" />}
        {tops.includes('sprinkles') && scoops.length > 0 && [0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x="-3.5" y="-1.2" width="7" height="2.4" rx="1.2" fill={['#FF6FA8', '#5BC0EB', '#FFD24A', '#7BD394'][i % 4]} transform={`translate(${82 + i * 7} ${topY + 2 + (i % 2) * 6}) rotate(${i * 50})`} />)}
        {tops.includes('wafer') && scoops.length > 0 && <g transform={`translate(116 ${topY - 2}) rotate(25)`}><rect x="-5" y="-26" width="10" height="30" rx="2" fill="#E8C48A" {...thin} /><path d="M-5-18h10M-5-10h10M-5-2h10" stroke="#C99B55" /></g>}
        {tops.includes('cherry') && <g transform={`translate(100 ${scoops.length ? topY - 10 : baseY - 6})`}><path d="M0-4q2-10 8-12" fill="none" stroke="#3E7A2A" strokeWidth="2.4" strokeLinecap="round" /><circle r="8" fill="#D7263D" {...ST} /><circle cx="-2.5" cy="-2.5" r="2" fill="#fff" opacity=".7" /></g>}
      </g>
    );
  },
  icon: (slot, o) => {
    if (slot === 'holder') return o.id === 'cup'
      ? <g><path d="M-14-6h28l-4 20h-20z" fill="#fff" {...ST} /><path d="M-8-6l1 20M0-6v20M8-6l-1 20" stroke="#F28DB2" strokeWidth="3" /></g>
      : <g><path d="M-13-8h26l-13 24z" fill={o.color} {...ST} /><path d="M-8-4l12 10M2-8l7 6M8-4l-12 10" stroke={o.color2} strokeWidth="1.6" /></g>;
    if (slot === 'scoops') return <Scoop c={o.color} x={0} y={2} r={17} />;
    if (o.id === 'cherry') return <g><path d="M0-4q2-10 8-12" fill="none" stroke="#3E7A2A" strokeWidth="2.4" strokeLinecap="round" /><circle r="10" cy="4" fill="#D7263D" {...ST} /></g>;
    if (o.id === 'wafer') return <g transform="rotate(25)"><rect x="-6" y="-16" width="12" height="32" rx="2" fill="#E8C48A" {...ST} /><path d="M-6-8h12M-6 0h12M-6 8h12" stroke="#C99B55" /></g>;
    if (o.id === 'sauce') return <path d="M-14-4q14-10 28 0q-2 10-6 5q-3 10-7 2q-4 8-7-1q-5 6-8-6z" fill="#4A2610" {...ST} />;
    return <g>{[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x="-5" y="-1.6" width="10" height="3.2" rx="1.6" fill={['#FF6FA8', '#5BC0EB', '#FFD24A', '#7BD394'][i % 4]} transform={`translate(${[-8, 6, -2, 9, -9, 2][i]} ${[-8, -7, 0, 6, 8, 10][i]}) rotate(${i * 55})`} />)}</g>;
  },
};

/* ---------- café: a cup seen from above ---------- */

const CUP_R: Record<string, number> = { S: 44, M: 54, L: 64 };

function LatteArt({ id, r, c }: { id: string; r: number; c: string }) {
  const k = r / 40;
  return (
    <g transform={`translate(96 100) scale(${k})`} fill={c} opacity=".95">
      {id === 'heart' && <path d={heart(0, 0, 16)} />}
      {id === 'star' && <path d={star(0, 0, 20, 9)} />}
      {id === 'leaf' && (<><path d="M0 22V-22" stroke={c} strokeWidth="3" />{[-16, -8, 0, 8, 16].map((y, i) => <path key={i} d={`M0 ${y}q-${14 - i}-8-${18 - i * 2} ${-2}M0 ${y}q${14 - i}-8 ${18 - i * 2} ${-2}`} stroke={c} strokeWidth="4" fill="none" strokeLinecap="round" />)}</>)}
      {id === 'bear' && (<><circle r="15" cy="3" /><circle cx="-12" cy="-10" r="6" /><circle cx="12" cy="-10" r="6" /><circle cx="-5" cy="0" r="1.8" fill="#6B4226" /><circle cx="5" cy="0" r="1.8" fill="#6B4226" /><ellipse cy="7" rx="5" ry="3.5" fill="#C9A27A" /></>)}
    </g>
  );
}

function SaucerThing({ id, x, y, s = 1 }: { id: string; x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {id === 'sugar' && <><rect x="-6" y="-6" width="12" height="12" rx="2" fill="#fff" {...thin} /><path d="M-6-2l12 0" stroke="#E4DED2" /></>}
      {id === 'mallow' && <rect x="-6" y="-5" width="12" height="10" rx="4" fill="#FFD6E5" {...thin} />}
      {id === 'biscuit' && <><circle r="9" fill="#D9A066" {...thin} /><circle cx="-3" cy="-2" r="1.2" fill="#8A5A2B" /><circle cx="3" cy="1" r="1.2" fill="#8A5A2B" /><circle cx="-1" cy="4" r="1.2" fill="#8A5A2B" /></>}
    </g>
  );
}

const Café: ShopArt = {
  item: (b) => {
    const size = first(b, 'size');
    const d = first(b, 'drink');
    const m = first(b, 'milk');
    const r = size ? CUP_R[size] : 54;
    const liquid = d ? (m ? mix(col('Café', 'drink', d), col('Café', 'milk', m), 0.42) : col('Café', 'drink', d)) : '';
    const ex = b.extras ?? [];
    const mallows = ex.filter((x) => x === 'mallow');
    const side = ex.filter((x) => x !== 'mallow');
    return (
      <g>
        <circle cx="100" cy="104" r="90" fill="#F3EEE6" {...ST} />
        <circle cx="100" cy="104" r="72" fill="none" stroke="#E2DACD" strokeWidth="3" />
        {!size ? <circle cx="96" cy="100" r="54" {...ghost} /> : (
          <g>
            <path d={`M${96 + r - 4} 88q${30} -6 ${30} 14t-30 12`} fill="none" stroke={INK} strokeWidth="13" strokeLinecap="round" />
            <path d={`M${96 + r - 4} 88q${30} -6 ${30} 14t-30 12`} fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
            <circle cx="96" cy="100" r={r} fill="#fff" {...ST} />
            <circle cx="96" cy="100" r={r - 7} fill={liquid || '#F7F3EC'} {...thin} />
            {m && d && <circle cx="96" cy="100" r={r - 9} fill="none" stroke={light(liquid, 0.45)} strokeWidth="5" opacity=".8" />}
            {!d && <text x="96" y="104" textAnchor="middle" fontSize="11" fontWeight="800" fill="#B3A894">empty cup</text>}
          </g>
        )}
        {size && d && first(b, 'art') && <LatteArt id={first(b, 'art')!} r={r - 9} c={m ? '#FFF8EC' : light(liquid, 0.55)} />}
        {size && mallows.map((_, i) => <SaucerThing key={i} id="mallow" x={96 + Math.cos(i * 2.1 + 0.6) * (r - 18)} y={100 + Math.sin(i * 2.1 + 0.6) * (r - 18)} />)}
        {side.map((id, i) => <SaucerThing key={i} id={id} x={30 + (i % 3) * 18} y={160 - Math.floor(i / 3) * 18 - (i % 3) * 6} s={1.1} />)}
      </g>
    );
  },
  icon: (slot, o) => {
    if (slot === 'size') { const r = { S: 9, M: 12, L: 15 }[o.id] ?? 12; return <g><circle r="17" fill="#F3EEE6" {...thin} /><circle r={r} fill="#fff" {...ST} /><circle r={r - 3} fill="#B07A4A" /></g>; }
    if (slot === 'drink') return <g><circle r="16" fill="#fff" {...ST} /><circle r="12" fill={o.color} /><path d="M-6-4q6-4 12 0" stroke="#fff" strokeWidth="2" fill="none" opacity=".5" /></g>;
    if (slot === 'milk') return <g><path d="M-9-14h18v6l4 6v16h-26V-2l4-6z" fill={o.color} {...ST} /><rect x="-13" y="2" width="26" height="8" fill={o.id === 'oat' ? '#D9B98A' : o.id === 'coco' ? '#8A5A2B' : '#5BC0EB'} /></g>;
    if (slot === 'art') return <g><circle r="17" fill="#B07A4A" {...thin} /><g transform="translate(-96 -100)"><LatteArt id={o.id} r={22} c="#FFF8EC" /></g></g>;
    return <SaucerThing id={o.id} x={0} y={0} s={1.8} />;
  },
};

/* ---------- sweets: a bag with a window ---------- */

export function Sweet({ id, x, y, s = 1, k = 0 }: { id: string; x: number; y: number; s?: number; k?: number }) {
  const rot = ((k * 47) % 60) - 30;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      {id === 'toffee' && <><path d="M-8 0l-6-6v12zM8 0l6-6v12z" fill="#F3E3C3" {...thin} /><ellipse rx="9" ry="6.5" fill="#C68642" {...thin} /></>}
      {id === 'lolly' && <><path d="M0 7v14" stroke="#fff" strokeWidth="3" /><path d="M0 7v14" stroke={INK} strokeWidth="1" opacity=".3" /><circle r="9" fill="#FF5FA2" {...thin} /><path d="M0 0a4 4 0 1 1 4 4a7 7 0 1 1-7-7" fill="none" stroke="#fff" strokeWidth="2" /></>}
      {id === 'bear' && <><circle cx="-4.5" cy="-8" r="3.2" fill="#FF8C42" /><circle cx="4.5" cy="-8" r="3.2" fill="#FF8C42" /><circle cy="-4" r="6" fill="#FF8C42" {...thin} /><ellipse cy="5" rx="7" ry="7.5" fill="#FF8C42" {...thin} /><circle cx="-2" cy="-5" r=".9" fill={INK} /><circle cx="2" cy="-5" r=".9" fill={INK} /></>}
      {id === 'mint' && <><circle r="8.5" fill="#fff" {...thin} />{[0, 60, 120].map((a) => <path key={a} d="M0-8v16" stroke="#3FB37F" strokeWidth="2.6" transform={`rotate(${a})`} />)}</>}
      {id === 'bean' && <ellipse rx="8.5" ry="5.5" fill={['#8E6BE0', '#FF6FA8', '#FFD24A', '#7BD394'][k % 4]} {...thin} />}
      {id === 'drop' && <><path d="M0-9q8 8 8 12a8 7 0 0 1-16 0q0-4 8-12z" fill="#5A341C" {...thin} /><path d="M-3 1q1-3 3-4" stroke="#8B5A3C" strokeWidth="1.5" /></>}
    </g>
  );
}

const Sweets: ShopArt = {
  item: (b, { uid }) => {
    const bag = first(b, 'bag');
    const c = bag ? col('Sweets', 'bag', bag) : '';
    const c2 = bag ? col('Sweets', 'bag', bag, 'color2') : '';
    const list = b.sweets ?? [];
    const at = spots(list.length, 70, 108, 60, 64, 4);
    return (
      <g>
        <defs>{bag && <pattern id={uid + 'bag'} width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill={c} />{(bag === 'pink' || bag === 'blue') && <rect width="7" height="16" fill={c2} />}</pattern>}</defs>
        <ellipse cx="100" cy="186" rx="60" ry="7" fill="rgba(0,0,0,.08)" />
        {!bag ? <path d="M50 64h100l8 120H42z" {...ghost} /> : (
          <g>
            <path d="M50 64h100l8 120H42z" fill={`url(#${uid}bag)`} {...ST} />
            <path d="M50 64l-6-14h112l-6 14" fill={dark(c, 0.08)} {...ST} />
            <path d="M88 50q12-22 24 0" fill="none" stroke={INK} strokeWidth="3" />
          </g>
        )}
        <rect x="62" y="98" width="76" height="80" rx="12" fill={bag ? '#FFFDF8' : 'transparent'} {...(bag ? ST : {})} />
        {list.map((id, i) => <Sweet key={i} id={id} x={at[i][0]} y={at[i][1]} k={i} s={1.05} />)}
        {bag && <rect x="62" y="98" width="76" height="80" rx="12" fill="rgba(255,255,255,.18)" {...ST} />}
        {bag && <path d="M70 106q10-4 14 6" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" opacity=".8" />}
        {bag && <text x="100" y="86" textAnchor="middle" fontFamily="'Bagel Fat One', Fredoka, sans-serif" fontSize="14" fill={bag === 'kraft' || bag === 'gold' ? '#5A2C10' : '#7A0F3A'}>SUGAR CUBE</text>}
      </g>
    );
  },
  icon: (slot, o) => (slot === 'bag'
    ? <g><path d="M-13-12h26l2 26h-30z" fill={o.color} {...ST} />{(o.id === 'pink' || o.id === 'blue') && <path d="M-7-11v24M1-11v24M9-11v24" stroke={o.color2} strokeWidth="3.5" />}<path d="M-13-12h26l2 26h-30z" fill="none" {...ST} /></g>
    : <Sweet id={o.id} x={0} y={o.id === 'lolly' ? -4 : 0} s={1.6} />),
};

/* ---------- deli: a stacked sandwich, side view ---------- */

const LAYER_H: Record<string, number> = { ham: 10, cheese: 8, lettuce: 10, tomato: 10, turkey: 10, cucumber: 9, egg: 10 };

function Layer({ id, y, w = 128 }: { id: string; y: number; w?: number }) {
  const x0 = 100 - w / 2;
  const h = LAYER_H[id] ?? 10;
  const c = col('Deli', 'fill', id);
  const c2 = col('Deli', 'fill', id, 'color2');
  const wave = (amp: number) => `M${x0 - 4} ${y}` + Array.from({ length: 8 }, (_, i) => `q${(w + 8) / 16} ${i % 2 ? amp : -amp} ${(w + 8) / 8} 0`).join('') + `v${h}H${x0 - 4}z`;
  if (id === 'tomato' || id === 'cucumber' || id === 'egg') {
    const n = 5;
    return (
      <g>
        {Array.from({ length: n }, (_, i) => (
          <g key={i} transform={`translate(${x0 + 12 + i * ((w - 24) / (n - 1))} ${y + h / 2})`}>
            <ellipse rx="14" ry={h / 2 + 1} fill={c} {...thin} />
            {id === 'egg' && <ellipse rx="6" ry={h / 2 - 1} fill="#FFC93C" />}
            {id === 'tomato' && <ellipse rx="9" ry={h / 2 - 2} fill="#F0705F" />}
            {id === 'cucumber' && <ellipse rx="10" ry={h / 2 - 2} fill="#D7EEB8" />}
          </g>
        ))}
      </g>
    );
  }
  if (id === 'cheese') return <g><path d={`M${x0 - 6} ${y}h${w + 12}v${h}h-${w + 12}z`} fill={c} {...thin} /><path d={`M${x0 + 10} ${y + h}l6 8 6-8M${x0 + w - 30} ${y + h}l6 10 6-10`} fill={c} {...thin} /><circle cx={x0 + 40} cy={y + 4} r="2" fill={c2} /><circle cx={x0 + 80} cy={y + 4} r="2.4" fill={c2} /></g>;
  if (id === 'lettuce') return <path d={wave(5)} fill={c} {...thin} />;
  return <g><path d={wave(2.5)} fill={c} {...thin} /><path d={`M${x0 + 6} ${y + h / 2 + 1}h${w - 12}`} stroke={c2} strokeWidth="1.5" strokeDasharray="10 6" /></g>;
}

const Deli: ShopArt = {
  item: (b) => {
    const br = first(b, 'bread');
    const bc = br ? col('Deli', 'bread', br) : '';
    const crust = br ? col('Deli', 'bread', br, 'color2') : '';
    const fill = b.fill ?? [];
    const sauce = first(b, 'sauce');
    let y = 158;
    const layers = fill.map((id) => { y -= LAYER_H[id] ?? 10; return { id, y }; });
    const top = y - 2;
    return (
      <g>
        <ellipse cx="100" cy="182" rx="88" ry="12" fill="#fff" {...ST} />
        <path d="M18 178q82 18 164 0" stroke="#E2DACD" strokeWidth="2" fill="none" />
        {!br ? <rect x="32" y="158" width="136" height="16" rx="6" {...ghost} /> : <rect x="32" y="158" width="136" height="16" rx="6" fill={bc} stroke={crust} strokeWidth="4" />}
        {br === 'seeded' && [44, 70, 96, 122, 150].map((x) => <ellipse key={x} cx={x} cy="166" rx="2" ry="1" fill="#6B4A2A" />)}
        {layers.map((l, i) => <Layer key={i} id={l.id} y={l.y} />)}
        {sauce && <path d={`M40 ${top + 2}q10 8 20 0t20 0t20 0t20 0t20 0t20 0`} stroke={col('Deli', 'sauce', sauce)} strokeWidth="5" fill="none" strokeLinecap="round" />}
        {br && fill.length > 0 && (
          <g>
            <path d={`M30 ${top}q0-30 70-30t70 30z`} fill={bc} stroke={crust} strokeWidth="4" />
            {br === 'seeded' && [60, 84, 108, 132].map((x, i) => <ellipse key={x} cx={x} cy={top - 14 - (i % 2) * 6} rx="2.4" ry="1.2" fill="#6B4A2A" />)}
            <path d={`M56 ${top - 16}q20-10 40-8`} stroke="#fff" strokeWidth="4" fill="none" opacity=".35" strokeLinecap="round" />
          </g>
        )}
      </g>
    );
  },
  icon: (slot, o) => {
    if (slot === 'bread') return <g><path d="M-15 12V-4q0-12 15-12t15 12v16z" fill={o.color} stroke={o.color2} strokeWidth="3.5" />{o.id === 'seeded' && <><ellipse cx="-5" cy="-4" rx="2" ry="1" fill="#6B4A2A" /><ellipse cx="5" cy="2" rx="2" ry="1" fill="#6B4A2A" /></>}</g>;
    if (slot === 'sauce') return <g><path d="M-8-14h16l2 6v20q0 4-4 4h-12q-4 0-4-4v-20z" fill={o.color} {...ST} /><rect x="-4" y="-18" width="8" height="5" fill="#fff" {...thin} /></g>;
    return <g transform="translate(-100 -5) "><Layer id={o.id} y={0} w={30} /></g>;
  },
};

/* ---------- cinema: popcorn, a drink and snacks on a tray ---------- */

const POP_H: Record<string, number> = { S: 44, M: 58, L: 74 };

function Snack({ id, x, y, s = 1 }: { id: string; x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {id === 'choc' && <><rect x="-14" y="-6" width="28" height="12" rx="2" fill="#6B3A1E" {...thin} /><rect x="-6" y="-6" width="12" height="12" fill="#E63B2E" /><rect x="-14" y="-6" width="28" height="12" rx="2" fill="none" {...thin} /></>}
      {id === 'gummy' && <><path d="M-12 4q4-12 10-4t10-4" stroke="#FF8C42" strokeWidth="5" fill="none" strokeLinecap="round" /><path d="M-10 8q6-8 10 0t10-2" stroke="#3FB34F" strokeWidth="5" fill="none" strokeLinecap="round" /></>}
      {id === 'nachos' && <><path d="M-14 6l8-14 6 12zM-4 6l8-14 8 14zM6 4l6-12 4 10z" fill="#F2C230" {...thin} /><ellipse cx="0" cy="8" rx="9" ry="3" fill="#E63B2E" /></>}
      {id === 'pretzel' && <path d="M0 6c-12 0-14-14-6-14c6 0 6 10 6 10s0-10 6-10c8 0 6 14-6 14z" fill="none" stroke="#B9803E" strokeWidth="5" strokeLinecap="round" />}
    </g>
  );
}

const Cinema: ShopArt = {
  item: (b) => {
    const pop = first(b, 'pop');
    const fl = first(b, 'flavour');
    const dr = first(b, 'drink');
    const h = pop ? POP_H[pop] : 58;
    const puff = fl ? col('Cinema', 'flavour', fl) : '#FFF3C4';
    const sn = b.snacks ?? [];
    return (
      <g>
        <path d="M14 160h172l-8 22H22z" fill="#5A3A22" {...ST} />
        <path d="M14 160h172" stroke="#8A5A2B" strokeWidth="5" />
        {!pop ? <path d="M42 158l-8-58h60l-8 58z" {...ghost} /> : (
          <g>
            {Array.from({ length: 9 }, (_, i) => <circle key={i} cx={40 + (i % 5) * 12 + (i > 4 ? 6 : 0)} cy={158 - h - (i > 4 ? 12 : 2)} r={9} fill={puff} {...thin} />)}
            <path d={`M34 ${158 - h}h62l-8 ${h}H42z`} fill="#fff" {...ST} />
            {[0, 1, 2, 3].map((i) => <path key={i} d={`M${40 + i * 15} ${158 - h}l${2 - i * 0.5} ${h}h7l${2 - i * 0.5}-${h}z`} fill="#E63B2E" />)}
            <path d={`M34 ${158 - h}h62l-8 ${h}H42z`} fill="none" {...ST} />
            <rect x="48" y={150 - h / 2 - 8} width="34" height="16" rx="3" fill="#FFD24A" {...thin} />
            <text x="65" y={150 - h / 2 + 4} textAnchor="middle" fontSize="10" fontWeight="900" fill="#7A0F1E">{pop}</text>
          </g>
        )}
        {!dr ? <path d="M118 158l-6-62h44l-6 62z" {...ghost} /> : (
          <g>
            <path d="M142 92l12-28" stroke="#fff" strokeWidth="6" strokeLinecap="round" /><path d="M142 92l12-28" stroke="#E63B2E" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="4 4" />
            <path d="M112 96h48l-6 62h-36z" fill="#fff" {...ST} />
            <path d="M115 116h42l-3 30h-36z" fill={col('Cinema', 'drink', dr)} />
            <path d="M110 90h52v8h-52z" fill="#E9EEF3" {...ST} />
            <path d="M120 122q6-4 10 0" stroke="#fff" strokeWidth="2.5" fill="none" opacity=".6" />
          </g>
        )}
        {sn.map((id, i) => <Snack key={i} id={id} x={58 + i * 30} y={172} s={0.9} />)}
      </g>
    );
  },
  icon: (slot, o) => {
    if (slot === 'pop') { const h = { S: 14, M: 20, L: 26 }[o.id] ?? 20; return <g transform={`translate(0 ${16 - h / 2})`}>{[-8, 0, 8].map((x) => <circle key={x} cx={x} cy={-h / 2 - 2} r="6" fill="#FFF3C4" {...thin} />)}<path d={`M-12 ${-h / 2}h24l-3 ${h}h-18z`} fill="#fff" {...ST} /><path d={`M-7 ${-h / 2}v${h}M3 ${-h / 2}v${h}`} stroke="#E63B2E" strokeWidth="4" /></g>; }
    if (slot === 'flavour') return <g>{[[-7, 2], [7, 2], [0, -7], [0, 8]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="8" fill={o.color} {...thin} />)}</g>;
    if (slot === 'drink') return <g><path d="M-11-14h22l-3 28h-16z" fill="#fff" {...ST} /><path d="M-10-4h20l-2 14h-16z" fill={o.color} /><path d="M2-14l5-8" stroke="#E63B2E" strokeWidth="2.5" /></g>;
    return <Snack id={o.id} x={0} y={0} s={1.3} />;
  },
};

export const FOOD_ART: Record<string, ShopArt> = { Bakery, Gelato, Café, Sweets, Deli, Cinema };
