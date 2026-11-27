// View state lives in the URL hash so links are shareable and the back button works.
//   #unit=fesb&country=PL&uni=PL%20WARSZAW01
export interface ViewState {
  unit?: string; // unit slug, e.g. "fesb"
  country?: string; // ISO code, e.g. "IT"
  uni?: string; // partner institution id (opens the details card)
  year?: number; // "godine" page: calendar year of mobilities (absent = whole period)
}

export function parseHash(hash: string): ViewState {
  const p = new URLSearchParams(hash.replace(/^#\/?/, ''));
  const s: ViewState = {};
  const unit = p.get('unit');
  const country = p.get('country');
  const uni = p.get('uni');
  if (unit) s.unit = unit.toLowerCase();
  if (country) s.country = country.toUpperCase();
  if (uni) s.uni = uni;
  const year = Number(p.get('year'));
  if (Number.isInteger(year) && year > 1900) s.year = year;
  return s;
}

export function formatHash(s: ViewState): string {
  const p = new URLSearchParams();
  if (s.unit) p.set('unit', s.unit);
  if (s.country) p.set('country', s.country);
  if (s.uni) p.set('uni', s.uni);
  if (s.year) p.set('year', String(s.year));
  const q = p.toString().replace(/\+/g, '%20');
  return q ? `#${q}` : '#';
}

export function sameHub(a: ViewState, b: ViewState): boolean {
  return (a.unit ?? '') === (b.unit ?? '') && (a.country ?? '') === (b.country ?? '');
}
