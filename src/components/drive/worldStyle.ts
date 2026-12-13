// How the drive's town looks: 'cartoon' is the 3D toy town (three/scene.ts), 'satellite' the top-down town
// seen from above like an aerial photo (render2d.ts + satellite.ts). Remembered on this device and in cloud saves.

export type WorldStyle = 'satellite' | 'cartoon';

export const WORLD_STYLE_KEY = 'pp-world-style';
export const DEFAULT_WORLD_STYLE: WorldStyle = 'cartoon';

/** A stored value as a world style (anything unknown is the default). */
export function parseWorldStyle(v: unknown): WorldStyle {
  return v === 'satellite' || v === 'cartoon' ? v : DEFAULT_WORLD_STYLE;
}

/** The saved choice (the default if none, or storage is blocked). */
export function loadWorldStyle(): WorldStyle {
  try { return parseWorldStyle(window.localStorage.getItem(WORLD_STYLE_KEY)); } catch { return DEFAULT_WORLD_STYLE; }
}

export function saveWorldStyle(s: WorldStyle): void {
  try { window.localStorage.setItem(WORLD_STYLE_KEY, parseWorldStyle(s)); } catch { /* private mode */ }
}

/** What actually gets drawn: the cartoon town needs WebGL, so without it you always get satellite. */
export function effectiveWorldStyle(pref: WorldStyle, webgl: boolean): WorldStyle {
  return webgl ? pref : 'satellite';
}

export const otherWorldStyle = (s: WorldStyle): WorldStyle => (s === 'cartoon' ? 'satellite' : 'cartoon');

export const WORLD_STYLE_LABEL: Record<WorldStyle, { icon: string; name: string }> = {
  satellite: { icon: '🛰️', name: 'Satellite' },
  cartoon: { icon: '🎨', name: 'Cartoon' },
};

/** Why the cartoon town can't be picked on this device. */
export const NO_WEBGL_REASON = 'Cartoon needs 3D graphics (WebGL), which this device doesn’t have.';

let glOk: boolean | null = null;
/** Can this browser draw WebGL at all? (Asked once; the test context is let go at once.) */
export function webglAvailable(): boolean {
  if (glOk !== null) return glOk;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    glOk = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { glOk = false; }
  return glOk;
}
