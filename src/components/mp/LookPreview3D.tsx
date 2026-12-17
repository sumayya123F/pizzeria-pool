// Your character in 3D, as you look at home and round town (the toy person, with your chef's hat and whatever you
// took from the drawer). Loads three.js only when it's shown; the flat picture stands in until then, and if 3D
// can't start.

import { useEffect, useRef, useState } from 'react';
import type { Look } from '../../game/shop';
import { useGear } from '../../state/gear';
import { CustomerBody } from '../shop/Customer';
import type { LookScene } from './lookScene';

const flat = (look: Look, close?: boolean) => <span className={'mp-look3d-flat' + (close ? ' close' : '')} aria-hidden="true"><CustomerBody look={look} mood="happy" /></span>;

/** `close`: just head and shoulders, standing still (for a small picture). */
export default function LookPreview3D({ look, close, spin = !close }: { look: Look; close?: boolean; spin?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const sc = useRef<LookScene | null>(null);
  const gear = useGear();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const now = useRef({ look, gear });
  now.current = { look, gear };
  useEffect(() => {
    let dead = false;
    import('./lookScene').then(({ createLookScene }) => {
      if (dead || !cv.current) return;
      try {
        sc.current = createLookScene(cv.current, { ...now.current, spin: !!spin, close, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches });
        setReady(true);
      } catch { setFailed(true); }
    }, () => setFailed(true));
    return () => { dead = true; sc.current?.dispose(); sc.current = null; };
  }, [close, spin]);
  useEffect(() => { sc.current?.set(look, gear); }, [look.skin, look.hair, look.shirt, look.hairStyle, gear]); // eslint-disable-line react-hooks/exhaustive-deps
  if (failed) return flat(look, close);
  return (
    <span className={'mp-look3d' + (close ? ' close' : '')} aria-hidden="true">
      <canvas ref={cv} />
      {!ready && flat(look, close)}
    </span>
  );
}
