// The photo album in the back room: every picture taken in Photo mode is kept here.
// Stored in IndexedDB (a small JPEG thumbnail plus the full picture), newest GALLERY_MAX only.
// If IndexedDB isn't there (some private modes), photos are kept in memory until the game closes.

export interface PhotoMeta {
  id: string;
  /** ms when it was taken */
  at: number;
  /** the pizza's name */
  name: string;
}
export interface PhotoRecord extends PhotoMeta {
  thumb: Blob;
  full: Blob;
}

/** Where photos are kept. IndexedDB in the browser; a Map in tests and private mode. */
export interface PhotoBackend {
  all(): Promise<PhotoRecord[]>;
  put(r: PhotoRecord): Promise<void>;
  remove(id: string): Promise<void>;
}

export const GALLERY_MAX = 30;
export type AddResult = 'saved' | 'full' | 'failed';

/** Is this error "the storage is full"? (Browsers name it differently.) */
export function isQuotaError(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false;
  const { name, code } = e as { name?: string; code?: number };
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22 || code === 1014;
}

export const newestFirst = <T extends PhotoMeta>(list: readonly T[]): T[] => list.slice().sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));

/** Ids of the oldest photos to drop so that at most `max` are left. */
export function overflowIds(list: readonly PhotoMeta[], max = GALLERY_MAX): string[] {
  return newestFirst(list).slice(Math.max(0, max)).map((p) => p.id);
}

/** The album: list, add (dropping the oldest when full) and delete, with change notifications. */
export class Gallery {
  private listeners = new Set<() => void>();
  constructor(private backend: PhotoBackend, readonly persistent = true, readonly max = GALLERY_MAX) {}

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
  private emit() { this.listeners.forEach((l) => l()); }

  /** Every photo, newest first (empty if storage can't be read). */
  async list(): Promise<PhotoRecord[]> {
    try { return newestFirst(await this.backend.all()); } catch { return []; }
  }

  /** Keeps a photo. When storage is full, the oldest photos make room (a few tries). */
  async add(r: PhotoRecord): Promise<AddResult> {
    let rest = (await this.list()).filter((p) => p.id !== r.id);
    for (let tries = 0; ; tries++) {
      try {
        await this.backend.put(r);
        break;
      } catch (e) {
        const full = isQuotaError(e);
        if (!full || !rest.length || tries >= 8) return full ? 'full' : 'failed';
        const oldest = rest[rest.length - 1];
        rest = rest.slice(0, -1);
        await this.backend.remove(oldest.id).catch(() => {});
      }
    }
    for (const id of overflowIds([r, ...rest], this.max)) await this.backend.remove(id).catch(() => {});
    this.emit();
    return 'saved';
  }

  async remove(id: string): Promise<boolean> {
    try {
      await this.backend.remove(id);
      this.emit();
      return true;
    } catch {
      return false;
    }
  }
}

/** Photos kept in memory only (tests, and browsers without IndexedDB). */
export function memoryBackend(): PhotoBackend {
  const m = new Map<string, PhotoRecord>();
  return {
    all: async () => [...m.values()],
    put: async (r) => { m.set(r.id, r); },
    remove: async (id) => { m.delete(id); },
  };
}

const DB = 'pp-photos';
const STORE = 'photos';

const req = <T>(r: IDBRequest<T>) => new Promise<T>((ok, bad) => { r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
const done = (tx: IDBTransaction) => new Promise<void>((ok, bad) => {
  tx.oncomplete = () => ok();
  tx.onerror = () => bad(tx.error);
  tx.onabort = () => bad(tx.error ?? new DOMException('aborted', 'AbortError'));
});

/** Opens the photo database. Rejects if IndexedDB is missing, blocked or too slow. */
export function idbBackend(): Promise<PhotoBackend> {
  return new Promise((ok, bad) => {
    let idb: IDBFactory;
    try { idb = window.indexedDB; } catch (e) { bad(e); return; }
    if (!idb) { bad(new Error('no indexedDB')); return; }
    const timer = setTimeout(() => bad(new Error('indexedDB timed out')), 4000);
    let open: IDBOpenDBRequest;
    try { open = idb.open(DB, 1); } catch (e) { clearTimeout(timer); bad(e); return; }
    open.onupgradeneeded = () => { if (!open.result.objectStoreNames.contains(STORE)) open.result.createObjectStore(STORE, { keyPath: 'id' }); };
    open.onerror = () => { clearTimeout(timer); bad(open.error); };
    open.onblocked = () => { clearTimeout(timer); bad(new Error('indexedDB blocked')); };
    open.onsuccess = () => {
      clearTimeout(timer);
      const db = open.result;
      const store = (mode: IDBTransactionMode) => { const tx = db.transaction(STORE, mode); return { tx, os: tx.objectStore(STORE) }; };
      ok({
        all: async () => (await req(store('readonly').os.getAll())) as PhotoRecord[],
        put: async (r) => { const { tx, os } = store('readwrite'); os.put(r); await done(tx); },
        remove: async (id) => { const { tx, os } = store('readwrite'); os.delete(id); await done(tx); },
      });
    };
  });
}

let shared: Promise<Gallery> | null = null;
/** The one album for this page: IndexedDB if it works, otherwise memory. */
export function getGallery(): Promise<Gallery> {
  shared ??= idbBackend().then((b) => new Gallery(b, true), () => new Gallery(memoryBackend(), false));
  return shared;
}

/* ---------- making the pictures ---------- */

async function decode(blob: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob); } catch { /* fall back to <img> */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise<void>((ok, bad) => { img.onload = () => ok(); img.onerror = () => bad(new Error('image')); img.src = url; });
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** Redraws a picture as a JPEG at most `maxW` wide (null if the browser can't). */
async function toJpeg(img: CanvasImageSource & { width: number; height: number }, maxW: number, quality: number): Promise<Blob | null> {
  const k = Math.min(1, maxW / img.width);
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#FFFDF7';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b && b.type === 'image/jpeg' ? b : null), 'image/jpeg', quality));
}

/** A gallery record from a photo: a small JPEG thumbnail and a full-size JPEG (or the original). */
export async function makeRecord(png: Blob, name: string, at = Date.now()): Promise<PhotoRecord> {
  const id = `ph-${at.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  try {
    const img = await decode(png);
    const [thumb, full] = await Promise.all([toJpeg(img, 240, 0.78), toJpeg(img, 1200, 0.88)]);
    return { id, at, name, thumb: thumb ?? png, full: full ?? png };
  } catch {
    return { id, at, name, thumb: png, full: png };
  }
}

/** Puts a freshly taken photo in the album. `say` reports a problem to the player. */
export async function keepPhoto(png: Blob, name: string, say?: (msg: string) => void): Promise<AddResult> {
  try {
    const g = await getGallery();
    const res = await g.add(await makeRecord(png, name));
    if (res === 'full') say?.('Your photo album is full. Delete some photos in the Room.');
    else if (res === 'failed') say?.('Couldn’t add the photo to your album.');
    return res;
  } catch {
    say?.('Couldn’t add the photo to your album.');
    return 'failed';
  }
}
