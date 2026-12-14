// Your jobs board: deeds round town count towards today's three jobs. Finished jobs wait on the board (the
// phone's Today app) for you to collect the pay.
import { useSyncExternalStore } from 'react';
import { lsGet, lsSet } from '../lib/storage';
import { ALL_DONE_BONUS, JOB_BY, dayKey, jobsFor, loadJobs, recordDeed, type Deed, type Job, type JobsSave } from '../game/today';

export const JOBS_KEY = 'pp-jobs';
const subs = new Set<() => void>();
let cache: { raw: string | null; day: string; save: JobsSave } | null = null;
let onFinish: ((j: Job) => void) | null = null;

export function getJobs(now = Date.now()): JobsSave {
  const raw = lsGet(JOBS_KEY), day = dayKey(now);
  if (!cache || cache.raw !== raw || cache.day !== day) cache = { raw, day, save: loadJobs(raw, day) };
  return cache.save;
}
function save(s: JobsSave) { lsSet(JOBS_KEY, JSON.stringify(s)); for (const f of subs) f(); }

/** Say what you did: the jobs board counts it. */
export function didDeed(d: Deed) {
  const { save: next, finished } = recordDeed(getJobs(), d);
  if (!finished.length && JSON.stringify(next.done) === JSON.stringify(getJobs().done)) return;
  save(next);
  for (const j of finished) onFinish?.(j);
}
/** Called when a job is finished (the app shows a toast). */
export const onJobFinished = (f: ((j: Job) => void) | null) => { onFinish = f; };

/** Collect a finished job's pay (once). Returns what it paid, or null. */
export function collectJob(id: string): { pay: number; rep: number; bonus: number } | null {
  const s = getJobs(), j = JOB_BY[id];
  if (!j || s.paid.includes(id) || (s.done[id] ?? 0) < j.need) return null;
  const paid = [...s.paid, id];
  const all = jobsFor(s.day).every((x) => paid.includes(x.id));
  const bonus = all && !s.bonus ? ALL_DONE_BONUS : 0;
  save({ ...s, paid, bonus: s.bonus || all });
  return { pay: j.pay, rep: j.rep, bonus };
}

export function useJobs(): JobsSave {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getJobs, getJobs);
}
