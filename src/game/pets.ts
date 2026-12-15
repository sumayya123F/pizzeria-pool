// Pets from Paws & Whiskers: the animals you can adopt, what they cost, and the jobs in a pet shop shift.
// Pure logic, no DOM: the saved list of your pets is in state/pets.ts.

export type PetKind = 'puppy' | 'kitten' | 'bunny' | 'goldfish' | 'budgie';
export interface PetInfo { kind: PetKind; name: string; price: number; pic: string; blurb: string; colour: string }
export const PET_INFO: Record<PetKind, PetInfo> = {
  puppy: { kind: 'puppy', name: 'Puppy', price: 25, pic: 'dog', blurb: 'Waggy, bouncy and loves a walk', colour: '#C98236' },
  kitten: { kind: 'kitten', name: 'Kitten', price: 20, pic: 'cat', blurb: 'Purrs, pounces and naps in the sun', colour: '#F08A24' },
  bunny: { kind: 'bunny', name: 'Bunny', price: 15, pic: 'rabbit', blurb: 'Soft ears and a twitchy nose', colour: '#D8D2C8' },
  goldfish: { kind: 'goldfish', name: 'Goldfish', price: 6, pic: 'tropfish', blurb: 'Swims round and round its bowl', colour: '#F2A23A' },
  budgie: { kind: 'budgie', name: 'Budgie', price: 10, pic: 'bird', blurb: 'Chirps a song every morning', colour: '#3DBE6A' },
};
export const PET_KINDS = Object.keys(PET_INFO) as PetKind[];

export interface Pet { id: string; kind: PetKind; name: string; /** 0 to 5 hearts: treats and toys fill it, it drops a heart a day */ joy: number; /** the day joy was last counted */ day: string }

/** Things for your pets, from the shelves. */
export const PET_GOODS = [
  { id: 'food', name: 'Pet food', price: 2, pic: 'bowl', joy: 1, desc: 'A tasty dinner: one heart' },
  { id: 'toy', name: 'Squeaky toy', price: 3, pic: 'ball', joy: 2, desc: 'Something to play with: two hearts' },
  { id: 'bed', name: 'Cosy bed', price: 8, pic: 'bed', joy: 5, desc: 'The comfiest nap ever: full of hearts' },
] as const;

/** Joy, a day later: one heart less for every day without a treat (never below 1). */
export function joyNow(p: Pet, today: string): number {
  if (p.day === today) return p.joy;
  const days = Math.max(0, Math.round((Date.parse(today) - Date.parse(p.day)) / 864e5));
  return Math.max(1, p.joy - days);
}
export const treat = (p: Pet, n: number, today: string): Pet => ({ ...p, joy: Math.min(5, joyNow(p, today) + n), day: today });

/* ---------- a shift: animals need things, you pick the right thing to do ---------- */

export type Need = 'feed' | 'wash' | 'play' | 'walk' | 'sell';
export const NEEDS: Record<Need, { verb: string; pic: string; says: string }> = {
  feed: { verb: 'Feed', pic: 'bowl', says: 'is hungry' },
  wash: { verb: 'Wash', pic: 'bubbles', says: 'is muddy' },
  play: { verb: 'Play', pic: 'ball', says: 'wants to play' },
  walk: { verb: 'Walk', pic: 'shoe', says: 'needs a walk' },
  sell: { verb: 'Hand over', pic: 'heart', says: 'is going home with a customer' },
};
/** Which needs each animal can have (fish don't go for walks). */
export const NEEDS_OF: Record<PetKind, Need[]> = {
  puppy: ['feed', 'wash', 'play', 'walk', 'sell'],
  kitten: ['feed', 'wash', 'play', 'sell'],
  bunny: ['feed', 'play', 'sell'],
  goldfish: ['feed', 'sell'],
  budgie: ['feed', 'play', 'sell'],
};
export const SHIFT_SECONDS = 60;
/** Pay for a shift: a base, and a little for every animal looked after (wrong picks cost a little). */
export const shiftPay = (right: number, wrong: number) => Math.max(2, Math.round((3 + right * 0.6 - wrong * 0.3) * 2) / 2);
