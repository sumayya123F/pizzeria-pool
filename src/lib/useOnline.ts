// Whether this device has an internet connection right now (it updates as the connection comes and goes).
import { useSyncExternalStore } from 'react';

const subscribe = (f: () => void) => {
  window.addEventListener('online', f);
  window.addEventListener('offline', f);
  return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); };
};
const get = () => navigator.onLine !== false;

export const useOnline = (): boolean => useSyncExternalStore(subscribe, get, () => true);
