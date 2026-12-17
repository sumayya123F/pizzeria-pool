// Your character: skin, hair colour, hairstyle and shirt (and the coat you wear as a chef). Saved on this device as
// 'pp-mp-look' and with your account; it's you when you walk round town, at home, at school and in rooms with friends.
// Chosen in "Play with friends", and (if you like) when you sign in or make an account.
import type { ReactNode } from 'react';
import type { Look } from '../../game/shop';
import { lsGet, lsSet } from '../../lib/storage';
import type { Role } from '../../mp/protocol';
import { CustomerBody } from '../shop/Customer';
import './looks.css';

export const LOOK_KEY = 'pp-mp-look';
const SKINS = ['#F6D3B3', '#E8B48F', '#C68A5E', '#A0663F', '#7A4B2C', '#5A3520'];
const HAIRS = ['#2B2118', '#5B3A1E', '#B23A2A', '#D9A84A', '#8A8A8A', '#1E3A6B'];
const SHIRTS = ['#C42F20', '#3B6FB6', '#2F8F46', '#E08A1E', '#7A4FB5', '#2A8C88', '#E86A9A', '#2B2118'];
const COATS = ['#FFFFFF', '#2B2118', '#C42F20', '#3B6FB6', '#2F8F46', '#E08A1E'];
const HAIR_STYLES: { id: Look['hairStyle']; label: string }[] = [{ id: 0, label: 'Short' }, { id: 1, label: 'Bob' }, { id: 2, label: 'Bun' }, { id: 3, label: 'Long' }];
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];

/** What you look like: the shirt you wear as a customer, the coat you wear as a chef. */
export interface MyLooks extends Look { coat: string }
const COLOR_RE = /^#[0-9a-f]{6}$/i;
export const randomLooks = (): MyLooks => ({ skin: pick(SKINS), hair: pick(HAIRS), hairStyle: Math.floor(Math.random() * 4) as Look['hairStyle'], shirt: pick(SHIRTS), coat: '#FFFFFF' });

/** A saved look, checked (null if it isn't one). */
export function readLooks(raw: string | null): MyLooks | null {
  try {
    const l = JSON.parse(raw || 'null');
    if (l && typeof l.skin === 'string' && COLOR_RE.test(l.skin) && COLOR_RE.test(l.hair) && COLOR_RE.test(l.shirt)) {
      return { skin: l.skin, hair: l.hair, shirt: l.shirt, hairStyle: [0, 1, 2, 3].includes(l.hairStyle) ? l.hairStyle : 0, coat: typeof l.coat === 'string' && COLOR_RE.test(l.coat) ? l.coat : '#FFFFFF' };
    }
  } catch { /* not a look */ }
  return null;
}
/** Your look on this device (a new random one the first time). */
export function loadLooks(): MyLooks {
  const saved = readLooks(lsGet(LOOK_KEY));
  if (saved) return saved;
  const l = randomLooks();
  saveLooks(l);
  return l;
}
export function saveLooks(l: MyLooks) { lsSet(LOOK_KEY, JSON.stringify(l)); }
/** Your look as a room sees it: chefs wear their coat. */
export function lookFor(l: MyLooks, role: Role): Look {
  return { skin: l.skin, hair: l.hair, hairStyle: l.hairStyle, shirt: role === 'chef' ? l.coat : l.shirt };
}
export function myLook(role: Role): Look {
  return lookFor(loadLooks(), role);
}

/** Choose what you look like, with a full-body preview (or `preview`, e.g. the chef in their hat and coat). */
export function LookPicker({ looks, role = 'customer', onChange, preview, title }: { looks: MyLooks; role?: Role; onChange: (l: MyLooks) => void; preview?: ReactNode; title?: string }) {
  const set = (patch: Partial<MyLooks>) => onChange({ ...looks, ...patch });
  const chef = role === 'chef';
  const swatches = (label: string, colors: string[], value: string, k: 'skin' | 'hair' | 'shirt' | 'coat', names?: string[]) => (
    <div className="mp-look-row">
      <p className="mp-label" id={`mp-look-${k}`}>{label}</p>
      <div className="mp-swatches" role="radiogroup" aria-labelledby={`mp-look-${k}`}>
        {colors.map((c, i) => (
          <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={names?.[i] ?? `${label} ${i + 1}`}
            className={'mp-swatch' + (value === c ? ' on' : '')} style={{ background: c }} onClick={() => set({ [k]: c })} />
        ))}
      </div>
    </div>
  );
  return (
    <section className="mp-look" aria-labelledby="mp-look-h">
      <div className="mp-look-pre" aria-hidden="true">
        {preview ?? <div className="mp-look-body"><CustomerBody look={lookFor(looks, 'customer')} mood="happy" /></div>}
      </div>
      <div className="mp-look-opts">
        <div className="mp-look-h">
          <h3 id="mp-look-h">{title ?? (chef ? 'Your chef look' : 'Your look')}</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange({ ...randomLooks(), coat: chef ? pick(COATS) : looks.coat, shirt: chef ? looks.shirt : pick(SHIRTS) })}>Surprise me</button>
        </div>
        {swatches('Skin', SKINS, looks.skin, 'skin')}
        {swatches('Hair colour', HAIRS, looks.hair, 'hair', ['Black hair', 'Brown hair', 'Red hair', 'Blond hair', 'Grey hair', 'Blue hair'])}
        <div className="mp-look-row">
          <p className="mp-label" id="mp-look-style">Hairstyle</p>
          <div className="mp-chips" role="radiogroup" aria-labelledby="mp-look-style">
            {HAIR_STYLES.map((h) => (
              <button key={h.id} type="button" role="radio" aria-checked={looks.hairStyle === h.id} className={'chip' + (looks.hairStyle === h.id ? ' on' : '')} onClick={() => set({ hairStyle: h.id })}>{h.label}</button>
            ))}
          </div>
        </div>
        {chef ? swatches('Chef coat', COATS, looks.coat, 'coat', ['White coat', 'Black coat', 'Red coat', 'Blue coat', 'Green coat', 'Orange coat'])
          : swatches('Shirt', SHIRTS, looks.shirt, 'shirt', ['Red shirt', 'Blue shirt', 'Green shirt', 'Orange shirt', 'Purple shirt', 'Teal shirt', 'Pink shirt', 'Black shirt'])}
      </div>
    </section>
  );
}
