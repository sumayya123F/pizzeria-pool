import type { Look } from '../../game/grocery';

/** A little picture of a product, drawn from its shape and colours (the same look as on the 3D shelves). */
export function GrocIcon({ look, size = 40 }: { look: Look; size?: number }) {
  const [shape, c1, c2 = c1] = look;
  const ink = 'rgba(43,33,24,.35)';
  let art: JSX.Element;
  switch (shape) {
    case 'ball': art = <><circle cx="24" cy="27" r="15" fill={c1} stroke={ink} /><path d="M24 12c0-4 2-6 4-7" stroke="#6B4A2A" strokeWidth="2" fill="none" /><ellipse cx="30" cy="9" rx="6" ry="3" fill={c2} transform="rotate(-20 30 9)" /><circle cx="18" cy="21" r="4" fill="#fff" opacity=".35" /></>; break;
    case 'oval': art = <><ellipse cx="24" cy="26" rx="12" ry="16" fill={c1} stroke={ink} transform="rotate(20 24 26)" /><ellipse cx="20" cy="20" rx="3" ry="5" fill="#fff" opacity=".3" transform="rotate(20 20 20)" /><circle cx="29" cy="12" r="2.5" fill={c2} /></>; break;
    case 'long': art = <><rect x="19" y="8" width="10" height="34" rx="5" fill={c1} stroke={ink} transform="rotate(25 24 25)" /><path d="M30 8l4-5M30 8l6-1M30 8l1-6" stroke={c2} strokeWidth="3" strokeLinecap="round" /></>; break;
    case 'bunch': art = <><path d="M24 6v8" stroke={c2} strokeWidth="3" />{[[18, 18], [30, 18], [24, 24], [16, 28], [32, 28], [24, 34], [20, 40], [28, 40]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="6" fill={c1} stroke={ink} />)}</>; break;
    case 'leafy': art = <><circle cx="24" cy="24" r="16" fill={c2} /><circle cx="18" cy="20" r="9" fill={c1} /><circle cx="30" cy="20" r="9" fill={c1} /><circle cx="24" cy="28" r="10" fill={c1} stroke={ink} /></>; break;
    case 'berries': art = <><path d="M8 26h32l-4 16H12z" fill="#fff" stroke={ink} /><path d="M10 32h28" stroke={c2} strokeWidth="2" />{[[14, 22], [22, 20], [30, 22], [36, 25], [18, 26], [27, 26]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5" fill={c1} stroke={ink} />)}</>; break;
    case 'box': art = <><rect x="11" y="6" width="26" height="38" rx="2" fill={c1} stroke={ink} /><rect x="11" y="18" width="26" height="12" fill={c2} /><circle cx="24" cy="24" r="4" fill="#fff" opacity=".8" /></>; break;
    case 'can': art = <><rect x="13" y="10" width="22" height="32" rx="3" fill={c1} stroke={ink} /><ellipse cx="24" cy="10" rx="11" ry="3" fill="#C9CED3" stroke={ink} /><rect x="13" y="20" width="22" height="12" fill={c2} /></>; break;
    case 'bottle': art = <><path d="M20 4h8v8c5 3 7 6 7 11v19a2 2 0 0 1-2 2H15a2 2 0 0 1-2-2V23c0-5 2-8 7-11z" fill={c1} stroke={ink} /><rect x="19.5" y="2" width="9" height="5" rx="1.5" fill={c2} /><rect x="13" y="24" width="22" height="11" fill={c2} /></>; break;
    case 'jar': art = <><rect x="10" y="14" width="28" height="30" rx="6" fill={c1} stroke={ink} /><rect x="11" y="7" width="26" height="8" rx="2" fill={c2} stroke={ink} /><rect x="14" y="24" width="20" height="10" rx="2" fill="#fff" opacity=".85" /></>; break;
    case 'carton': art = <><path d="M14 14l10-8 10 8v30H14z" fill={c1} stroke={ink} /><path d="M14 14h20" stroke={ink} /><rect x="14" y="24" width="20" height="12" fill={c2} /></>; break;
    case 'bag': art = <><path d="M12 10h24l2 6-2 26a3 3 0 0 1-3 2H15a3 3 0 0 1-3-2L10 16z" fill={c1} stroke={ink} /><path d="M10 16h28" stroke={ink} /><ellipse cx="24" cy="29" rx="9" ry="7" fill={c2} /></>; break;
    case 'tub': art = <><path d="M9 18h30l-3 24H12z" fill={c1} stroke={ink} /><rect x="7" y="13" width="34" height="6" rx="2" fill={c2} stroke={ink} /><rect x="14" y="25" width="20" height="8" rx="2" fill={c2} opacity=".6" /></>; break;
    case 'loaf': art = <><path d="M6 34V24c0-8 8-12 18-12s18 4 18 12v10a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill={c1} stroke={ink} /><path d="M16 18l-2 6M24 16l-1 7M32 18l1 6" stroke={c2} strokeWidth="2.5" strokeLinecap="round" /></>; break;
    case 'pot': art = <><path d="M14 30h20l-3 14H17z" fill="#B5552E" stroke={ink} /><path d="M24 30V16M20 30l-4-10M28 30l4-10" stroke={c2} strokeWidth="2.5" /><circle cx="24" cy="12" r="6" fill={c1} stroke={ink} /><circle cx="15" cy="18" r="5" fill={c1} stroke={ink} /><circle cx="33" cy="18" r="5" fill={c1} stroke={ink} /></>; break;
    case 'roll': art = <><rect x="8" y="10" width="32" height="30" rx="4" fill={c1} stroke={ink} /><ellipse cx="24" cy="10" rx="16" ry="4" fill="#fff" stroke={ink} /><circle cx="24" cy="10" r="3" fill="#C9B89A" /><rect x="8" y="22" width="32" height="8" fill={c2} /></>; break;
    case 'tube': art = <><path d="M16 6h16l-2 30H18z" fill={c1} stroke={ink} /><rect x="19" y="36" width="10" height="7" rx="2" fill={c2} stroke={ink} /><rect x="17" y="16" width="14" height="8" fill={c2} opacity=".7" /></>; break;
    case 'tray': art = <><rect x="5" y="26" width="38" height="14" rx="3" fill={c2} stroke={ink} /><ellipse cx="17" cy="27" rx="9" ry="6" fill={c1} stroke={ink} /><ellipse cx="31" cy="27" rx="9" ry="6" fill={c1} stroke={ink} /></>; break;
  }
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">{art}</svg>;
}
