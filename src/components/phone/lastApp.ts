// The app the phone was last on, so the Phone button opens it where you left it (kept apart from the phone
// itself, which loads only when it first opens).

import type { PhoneApp } from './SliceMaps';

let last: PhoneApp | null = null;
export const lastPhoneApp = () => last;
export const setLastPhoneApp = (a: PhoneApp) => { last = a; };
