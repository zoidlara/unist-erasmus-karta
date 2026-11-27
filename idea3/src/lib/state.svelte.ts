// Shared UI state (Svelte 5 runes) + URL-hash sync.
// Hash format: #city=Bologna-IT&unit=fesb,efst
import type { Model } from './data';

export const ui = $state({
  /** selected UNIST unit institution ids; empty = all of UNIST */
  units: [] as string[],
  /** hovered unit row (preview, not committed) */
  hoverUnit: null as string | null,
  /** hovered destination city key (map or list) */
  hoverCity: null as string | null,
  /** destination card open for this city key */
  city: null as string | null,
  /** partner institution highlighted inside the card (from search) */
  focusInst: null as string | null,
  /** bump to ask the map to fly to the current city / a set of cities */
  flyTo: null as { keys: string[]; n: number } | null,
  sheet: 'peek' as 'peek' | 'half' | 'full',
  /** route drawing: flow tree by country (default) or one arc per destination */
  lines: 'bundle' as 'bundle' | 'direct',
});

export const reducedMotion = (() => {
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  // `?reduced-motion` in the URL forces the reduced-motion path (handy for demos/testing).
  const forced = typeof location !== 'undefined' && new URLSearchParams(location.search).has('reduced-motion');
  const s = $state({ on: forced || (mq?.matches ?? false) });
  mq?.addEventListener('change', (e) => (s.on = forced || e.matches));
  return s;
})();

let flyCounter = 0;
export function requestFly(keys: string[]) {
  ui.flyTo = { keys, n: ++flyCounter };
}

export function openCity(key: string | null, opts: { fly?: boolean; inst?: string | null } = {}) {
  ui.city = key;
  ui.focusInst = opts.inst ?? null;
  if (key && opts.fly !== false) requestFly([key]);
  if (key && ui.sheet === 'peek') ui.sheet = 'half';
}

export function toggleUnit(id: string) {
  const i = ui.units.indexOf(id);
  ui.units = i >= 0 ? ui.units.filter((u) => u !== id) : [...ui.units, id];
}

// ── hash sync ────────────────────────────────────────────────────────────
export function stateToHash(m: Model): string {
  const p: string[] = [];
  if (ui.city) p.push(`city=${encodeURIComponent(ui.city)}`);
  const keys = ui.units.map((id) => m.unitById.get(id)?.key).filter(Boolean);
  if (keys.length) p.push(`unit=${keys.join(',')}`);
  if (ui.lines === 'direct') p.push('lines=direct');
  return p.length ? `#${p.join('&')}` : '';
}

export function applyHash(m: Model, hash: string): boolean {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const city = params.get('city');
  const units = (params.get('unit') ?? '').split(',').map((k) => m.unitByKey.get(k)?.id).filter((x): x is string => !!x);
  const cityKey = city && m.cityByKey.has(city) ? city : null;
  const changedCity = cityKey !== ui.city;
  ui.units = units;
  ui.lines = params.get('lines') === 'direct' ? 'direct' : 'bundle';
  ui.city = cityKey;
  if (!cityKey) ui.focusInst = null;
  else if (ui.sheet === 'peek') ui.sheet = 'half';
  return changedCity;
}
