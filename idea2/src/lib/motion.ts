// All motion goes through here so prefers-reduced-motion is respected everywhere.
const mq = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

export function reducedMotion(): boolean {
  if (typeof location !== 'undefined' && /[?&]motion=reduce/.test(location.search)) return true; // test hook
  return !!mq?.matches;
}

/** Duration helper: returns 0 when motion is reduced (unless a minimum cross-fade is given). */
export function dur(ms: number, reducedMs = 0): number {
  return reducedMotion() ? reducedMs : ms;
}
