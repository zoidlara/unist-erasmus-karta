// Data loading + derived structures (docs/data-model.md "Derived structures").
import type { Agreement, Country, ErasmusData, Institution, Region } from './types';
import type { ViewState } from './route';
import { dict, nm, plural, t } from './i18n';

export type StationKind = 'country' | 'uni' | 'unit';

export interface HubStation {
  key: string; // unique within a hub view, e.g. "country:IT", "uni:I BOLOGNA01@unist-fesb"
  kind: StationKind;
  refId: string; // country code / institution id
  label: string;
  count: number;
  eu: boolean;
  aria: string;
  column?: number; // aligned layouts (country hub): same university = same column on every line
}
export interface HubLine {
  id: string;
  name: string;
  color: string;
  stations: HubStation[];
  full?: number; // stations on this line in the unfiltered Split view (keeps the geometry fixed under a filter)
  empty?: boolean; // filtered faculty has no partners in this region: drawn faint
  endColumn?: number; // aligned layouts: last column this line reaches in the unfiltered view
}
export interface HubData {
  kind: 'home' | 'unit' | 'country';
  key: string; // identity of the hub, e.g. "home", "unit:fesb", "country:IT", "country:IT|fesb"
  baseKey: string; // key without the year: same baseKey = same geometry (year change redraws in place)
  maxCount?: number; // fixed size scale for stations (years page: comparable between years)
  hubLabel: string;
  hubSub?: string;
  hubEu?: boolean;
  hubAria: string;
  title: string; // subtitle line under the headline
  lines: HubLine[];
  aligned: boolean;
  stationMode: 'country' | 'uni';
  complex: HubStation[]; // faculty "station complex" (home/unit hubs)
  selectedUnit?: string; // unit id
  stub?: { label: string; aria: string };
  empty?: string;
  counts: { lines: number; stations: number };
}

/** Faculty line colours for the country view (README Q3b). Not part of the data model (yet). */
const UNIT_COLORS: Record<string, string> = {
  efst: '#1f77b4',
  fesb: '#d62728',
  fgag: '#8c564b',
  ffst: '#9467bd',
  ktf: '#17a2b8',
  kbf: '#7b4173',
  kifst: '#2ca02c',
  mefst: '#e377c2',
  pfst: '#393b79',
  pravst: '#b8860b',
  pmfst: '#9a9b1c',
  umas: '#ad494a',
  oss: '#637939',
  ozs: '#6baed6',
  forenzika: '#636363',
  mora: '#5a7aa8',
};
const EXTRA_COLORS = ['#e7298a', '#66a61e', '#a6761d', '#7570b3', '#1b9e77', '#d95f02'];
const UNI_MODE_MAX = 12; // §5.3 C: a unit hub with ≤ this many partners shows universities directly

export type Mode = 'agreements' | 'years';

export class Model {
  readonly mode: Mode;
  readonly years: number[]; // calendar years that have mobilities in the data
  readonly data: ErasmusData;
  readonly homeId: string;
  readonly home: Institution;
  readonly regions: Region[];
  readonly units: Institution[]; // ordered by number of agreements (desc)
  readonly partners: Institution[];
  readonly inst = new Map<string, Institution>();
  readonly country = new Map<string, Country>();
  readonly region = new Map<string, Region>();
  readonly byPartner = new Map<string, Agreement[]>();
  readonly byUnit = new Map<string, Agreement[]>();
  private unitSlug = new Map<string, string>();
  private slugUnit = new Map<string, string>();
  private colorOf = new Map<string, string>();

  constructor(data: ErasmusData, mode: Mode = 'agreements') {
    this.data = data;
    this.mode = mode;
    this.years = [...new Set(data.agreements.flatMap((a) => Object.keys(a.mobilities ?? {}).map(Number)))].sort();
    this.homeId = data.meta.homeId;
    for (const i of data.institutions) this.inst.set(i.id, i);
    for (const c of data.countries) this.country.set(c.code, c);
    for (const r of data.regions) this.region.set(r.id, r);
    this.regions = [...data.regions].sort((a, b) => a.order - b.order);
    const home = this.inst.get(this.homeId);
    if (!home) throw new Error(`home institution ${this.homeId} missing`);
    this.home = home;

    const homeSide = new Set([this.homeId]);
    for (const i of data.institutions) if (i.parentId === this.homeId) homeSide.add(i.id);
    for (const a of data.agreements) {
      if (!homeSide.has(a.a)) continue; // UNIST-only view
      push(this.byPartner, a.b, a);
      push(this.byUnit, a.a, a);
    }
    this.units = data.institutions
      .filter((i) => i.parentId === this.homeId)
      .sort((x, y) => (this.byUnit.get(y.id)?.length ?? 0) - (this.byUnit.get(x.id)?.length ?? 0) || nm(x.name).localeCompare(nm(y.name), 'hr'));
    this.partners = data.institutions.filter((i) => this.byPartner.has(i.id));

    let extra = 0;
    for (const u of this.units) {
      const slug = u.id.startsWith('unist-') ? u.id.slice(6) : (u.short ?? u.id).toLowerCase().replace(/[^a-z0-9]+/g, '-');
      this.unitSlug.set(u.id, slug);
      this.slugUnit.set(slug, u.id);
      this.colorOf.set(u.id, UNIT_COLORS[slug] ?? EXTRA_COLORS[extra++ % EXTRA_COLORS.length]);
    }
    this.colorOf.set(this.homeId, '#14213D');
  }

  slugOf(unitId: string): string | undefined {
    return this.unitSlug.get(unitId);
  }
  unitFromSlug(slug?: string): Institution | undefined {
    if (!slug) return undefined;
    const id = this.slugUnit.get(slug);
    return id ? this.inst.get(id) : undefined;
  }
  unitColor(id: string): string {
    return this.colorOf.get(id) ?? '#14213D';
  }
  unitShort(id: string): string {
    if (id === this.homeId) return t('shared');
    const u = this.inst.get(id);
    return u?.short ?? (u ? nm(u.name) : id);
  }
  countryLabel(code: string, short = false): string {
    if (short) {
      const s = dict('countryShort')[code];
      if (s) return s;
    }
    const c = this.country.get(code);
    return c ? nm(c.name) : code;
  }
  uniLabel(i: Institution): string {
    return i.short ?? i.name.local ?? i.name.en;
  }
  uniName(i: Institution): string {
    return i.name.hr ?? i.name.en;
  }
  cityName(i: Institution): string {
    return nm(i.city);
  }

  /** Clean up a state coming from the URL: drop unknown ids and impossible combinations. */
  normalize(s: ViewState): ViewState {
    const out: ViewState = {};
    if (this.unitFromSlug(s.unit)) out.unit = s.unit;
    if (s.country && this.country.has(s.country)) out.country = s.country;
    if (s.uni && this.byPartner.has(s.uni)) {
      out.uni = s.uni;
      const uni = this.inst.get(s.uni)!;
      // a university card always lives in its own country hub
      if (out.country !== uni.country) out.country = uni.country;
      const unit = this.unitFromSlug(out.unit);
      if (unit && !this.byPartner.get(s.uni)!.some((a) => a.a === unit.id)) delete out.unit;
    }
    if (this.mode === 'years' && s.year && this.years.includes(s.year)) out.year = s.year;
    return out;
  }

  agreementsOf(unitId?: string): Agreement[] {
    if (!unitId) return [...this.byPartner.values()].flat();
    return this.byUnit.get(unitId) ?? [];
  }

  partnerCount(unitId?: string): number {
    return new Set(this.agreementsOf(unitId).map((a) => a.b)).size;
  }

  hubData(s: ViewState): HubData {
    const unit = this.unitFromSlug(s.unit);
    if (this.mode === 'years') {
      if (s.country && this.country.has(s.country)) return this.countryHubYears(s.country, unit, s.year);
      return this.homeHubYears(unit, s.year);
    }
    if (s.country && this.country.has(s.country)) return this.countryHub(s.country, unit);
    return this.homeHub(unit);
  }

  // ---------------------------------------------------------------- years page (mobilities per calendar year)
  /** "2021–2024" or "2023" */
  period(year?: number): string {
    if (year) return String(year);
    return this.years.length ? `${this.years[0]}–${this.years[this.years.length - 1]}` : '';
  }
  /** people who went under one agreement, in one year or over the whole period */
  mob(a: Agreement, year?: number): number {
    if (!a.mobilities) return 0;
    if (year) return a.mobilities[String(year)] ?? 0;
    let n = 0;
    for (const v of Object.values(a.mobilities)) n += v;
    return n;
  }
  mobOf(ags: Agreement[], year?: number): number {
    let n = 0;
    for (const a of ags) n += this.mob(a, year);
    return n;
  }
  /** largest value of `key` groups in any single year (or over the period), for a stable size scale */
  private maxOver(ags: Agreement[], key: (a: Agreement) => string, year?: number): number {
    const ys = year ? this.years : [undefined];
    let max = 1;
    for (const y of ys) {
      const sum = new Map<string, number>();
      for (const a of ags) sum.set(key(a), (sum.get(key(a)) ?? 0) + this.mob(a, y));
      for (const v of sum.values()) max = Math.max(max, v);
    }
    return max;
  }

  private complexStationsYears(year?: number): HubStation[] {
    const total = this.mobOf(this.agreementsOf(), year);
    const units = this.units
      .filter((u) => this.mobOf(this.byUnit.get(u.id) ?? []) > 0)
      .map((u) => {
        const n = this.mobOf(this.byUnit.get(u.id) ?? [], year);
        return {
          key: `unit:${u.id}`,
          kind: 'unit' as const,
          refId: u.id,
          label: u.short ?? nm(u.name),
          count: n,
          eu: true,
          aria: t('stationUnit', { name: `${u.short ?? ''} ${nm(u.name)}`.trim(), n: plural(n, 'mobility') }),
        };
      });
    return [{ key: 'unit:*', kind: 'unit', refId: '*', label: t('allUnits'), count: total, eu: true, aria: t('allUnitsAriaYears', { n: plural(total, 'mobility') }) }, ...units];
  }

  private homeHubYears(unit?: Institution, year?: number): HubData {
    const all = this.agreementsOf();
    const ags = this.agreementsOf(unit?.id);
    const countryOf = (a: Agreement) => this.inst.get(a.b)!.country;
    const regionOfC = (code: string) => this.country.get(code)?.region;
    const period = this.period(year);
    const lines: HubLine[] = [];
    let stationCount = 0;
    for (const r of this.regions) {
      // slots come from the whole period, all faculties: neither a year nor a filter moves the map
      const fullTotals = new Map<string, number>();
      for (const a of all) {
        const c = countryOf(a);
        if (regionOfC(c) === r.id) fullTotals.set(c, (fullTotals.get(c) ?? 0) + this.mob(a));
      }
      const slotOrder = [...fullTotals.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1] || this.countryLabel(a[0]).localeCompare(this.countryLabel(b[0]), 'hr'));
      if (!slotOrder.length) continue;
      const slot = new Map(slotOrder.map(([code], k) => [code, k]));
      const now = new Map<string, number>();
      for (const a of ags) {
        const c = countryOf(a);
        if (slot.has(c)) now.set(c, (now.get(c) ?? 0) + this.mob(a, year));
      }
      const stations: HubStation[] = [...now.entries()]
        .filter(([, n]) => n > 0)
        .sort((a, b) => slot.get(a[0])! - slot.get(b[0])!)
        .map(([code, n]) => {
          const c = this.country.get(code)!;
          return {
            key: `country:${code}`,
            kind: 'country' as const,
            refId: code,
            label: this.countryLabel(code, true),
            count: n,
            eu: c.eu,
            column: slot.get(code),
            aria: t('stationCountry', { name: nm(c.name), n: plural(n, 'mobility'), eu: c.eu ? t('eu') : t('nonEu') }),
          };
        });
      stationCount += stations.length;
      lines.push({ id: r.id, name: nm(r.name), color: r.color, stations, full: slotOrder.length, empty: !stations.length });
    }
    const unitName = unit ? unit.short ?? nm(unit.name) : '';
    const base = unit ? `unit:${this.slugOf(unit.id)}` : 'home';
    return {
      kind: unit ? 'unit' : 'home',
      key: `${base}@${year ?? 'all'}`,
      baseKey: base,
      maxCount: this.maxOver(ags, countryOf, year),
      hubLabel: this.cityName(this.home),
      hubSub: unit ? unitName : undefined,
      hubAria: unit ? t('hubAriaUnit', { unit: nm(unit.name) }) : t('hubAriaHome'),
      title: unit ? t('subUnitYears', { period, unit: nm(unit.name) }) : t('subHomeYears', { period }),
      lines,
      aligned: false,
      stationMode: 'country',
      complex: this.complexStationsYears(year),
      selectedUnit: unit?.id,
      counts: { lines: lines.filter((l) => !l.empty).length, stations: stationCount },
    };
  }

  private countryHubYears(code: string, unit?: Institution, year?: number): HubData {
    const c = this.country.get(code)!;
    const period = this.period(year);
    const inCountry = this.agreementsOf(unit?.id).filter((a) => this.inst.get(a.b)?.country === code && this.mob(a) > 0);
    // columns / lines from the whole period, so changing the year never moves anything
    const unitsPerUni = new Map<string, Set<string>>();
    const totalPerUni = new Map<string, number>();
    for (const a of inCountry) {
      if (!unitsPerUni.has(a.b)) unitsPerUni.set(a.b, new Set());
      unitsPerUni.get(a.b)!.add(a.a);
      totalPerUni.set(a.b, (totalPerUni.get(a.b) ?? 0) + this.mob(a));
    }
    const unis = [...unitsPerUni.keys()]
      .map((id) => this.inst.get(id)!)
      .sort((x, y) => unitsPerUni.get(y.id)!.size - unitsPerUni.get(x.id)!.size || totalPerUni.get(y.id)! - totalPerUni.get(x.id)! || this.uniLabel(x).localeCompare(this.uniLabel(y)));
    const col = new Map(unis.map((u, i) => [u.id, i]));
    const order = [...this.units.map((u) => u.id), this.homeId];
    const unitIds = [...new Set(inCountry.map((a) => a.a))].sort((x, y) => order.indexOf(x) - order.indexOf(y));
    let shown = new Set<string>();
    let total = 0;
    const lines: HubLine[] = unitIds.map((uid) => {
      const mine = inCountry.filter((a) => a.a === uid);
      const per = new Map<string, number>();
      for (const a of mine) per.set(a.b, (per.get(a.b) ?? 0) + this.mob(a, year));
      const stations = [...per.entries()]
        .filter(([, n]) => n > 0)
        .sort((a, b) => col.get(a[0])! - col.get(b[0])!)
        .map(([id, n]) => {
          shown.add(id);
          total += n;
          const i = this.inst.get(id)!;
          return {
            key: `uni:${id}@${uid}`,
            kind: 'uni' as const,
            refId: id,
            label: this.uniLabel(i),
            count: n,
            eu: c.eu,
            column: col.get(id),
            aria: t('stationUni', { name: this.uniName(i), city: this.cityName(i), country: nm(c.name), n: plural(n, 'mobility') }),
          };
        });
      return {
        id: uid,
        name: uid === this.homeId ? t('shared') : this.unitShort(uid),
        color: this.unitColor(uid),
        stations,
        empty: !stations.length,
        endColumn: Math.max(0, ...mine.map((a) => col.get(a.b)!)),
      };
    });
    shown = new Set(shown);
    const cname = nm(c.name);
    const unitName = unit ? unit.short ?? nm(unit.name) : '';
    const base = unit ? `country:${code}|${this.slugOf(unit.id)}` : `country:${code}`;
    return {
      kind: 'country',
      key: `${base}@${year ?? 'all'}`,
      baseKey: base,
      maxCount: this.maxOver(inCountry, (a) => `${a.a}|${a.b}`, year),
      hubLabel: this.countryLabel(code, true),
      hubSub: unit ? `${unitName} · ${plural(total, 'mobility')}` : plural(total, 'mobility'),
      hubEu: c.eu,
      hubAria: t('hubAriaCountry', { country: cname }),
      title: unit ? t('subCountryUnitYears', { period, country: cname, unit: nm(unit.name) }) : t('subCountryYears', { period, country: cname }),
      lines,
      aligned: true,
      stationMode: 'uni',
      complex: [],
      selectedUnit: unit?.id,
      stub: {
        label: unit ? `${unitName} · ${this.cityName(this.home)}` : this.cityName(this.home),
        aria: t('stubAria', { target: unit ? `${unitName}, ${this.cityName(this.home)}` : this.cityName(this.home) }),
      },
      empty: total ? undefined : t('emptyYear', { unit: unitName || 'UNIST-a', country: cname, period }),
      counts: { lines: lines.filter((l) => !l.empty).length, stations: shown.size },
    };
  }

  private complexStations(): HubStation[] {
    const total = this.partners.length;
    const all: HubStation = {
      key: 'unit:*',
      kind: 'unit',
      refId: '*',
      label: t('allUnits'),
      count: total,
      eu: true,
      aria: t('allUnitsAria', { n: plural(total, 'partnerUni') }),
    };
    const units = this.units
      .filter((u) => this.byUnit.has(u.id))
      .map((u) => {
        const n = this.partnerCount(u.id);
        return {
          key: `unit:${u.id}`,
          kind: 'unit' as const,
          refId: u.id,
          label: u.short ?? nm(u.name),
          count: n,
          eu: true,
          aria: t('stationUnit', { name: `${u.short ?? ''} ${nm(u.name)}`.trim(), n: plural(n, 'partnerUni') }),
        };
      });
    return [all, ...units];
  }

  private homeHub(unit?: Institution): HubData {
    const ags = this.agreementsOf(unit?.id);
    const partnerIds = [...new Set(ags.map((a) => a.b))];
    const uniMode = !!unit && partnerIds.length <= UNI_MODE_MAX;
    const lines: HubLine[] = [];
    let stationCount = 0;
    const regionOf = (i: Institution) => this.country.get(i.country)?.region;
    for (const r of this.regions) {
      // the unfiltered view decides which lines exist and how long they are, so a filter never moves the map
      const full = new Set(this.partners.filter((i) => regionOf(i) === r.id).map((i) => i.country)).size;
      if (!full) continue;
      const inRegion = partnerIds.map((id) => this.inst.get(id)!).filter((i) => regionOf(i) === r.id);
      if (!inRegion.length) {
        lines.push({ id: r.id, name: nm(r.name), color: r.color, stations: [], full, empty: true });
        continue;
      }
      let stations: HubStation[];
      if (uniMode) {
        const perCountry = countBy(inRegion, (i) => i.country);
        stations = inRegion
          .sort((x, y) => perCountry[y.country] - perCountry[x.country] || x.country.localeCompare(y.country) || this.uniLabel(x).localeCompare(this.uniLabel(y)))
          .map((i) => this.uniStation(i, `uni:${i.id}`));
      } else {
        // every country keeps its slot from the unfiltered view; a filter only hides stations and changes counts
        const fullPer = countBy(this.partners.filter((i) => regionOf(i) === r.id), (i) => i.country);
        const slot = new Map(
          Object.entries(fullPer)
            .sort((a, b) => b[1] - a[1] || this.countryLabel(a[0]).localeCompare(this.countryLabel(b[0]), 'hr'))
            .map(([code], k) => [code, k]),
        );
        const perCountry = countBy(inRegion, (i) => i.country);
        stations = Object.entries(perCountry)
          .sort((a, b) => slot.get(a[0])! - slot.get(b[0])!)
          .map(([code, n]) => {
            const c = this.country.get(code)!;
            return {
              key: `country:${code}`,
              kind: 'country' as const,
              refId: code,
              label: this.countryLabel(code, true),
              count: n,
              eu: c.eu,
              column: slot.get(code),
              aria: t('stationCountry', { name: nm(c.name), n: plural(n, 'partnerUni'), eu: c.eu ? t('eu') : t('nonEu') }),
            };
          });
      }
      stationCount += stations.length;
      lines.push({ id: r.id, name: nm(r.name), color: r.color, stations, full });
    }
    const unitName = unit ? unit.short ?? nm(unit.name) : '';
    return {
      kind: unit ? 'unit' : 'home',
      key: unit ? `unit:${this.slugOf(unit.id)}` : 'home',
      baseKey: unit ? `unit:${this.slugOf(unit.id)}` : 'home',
      hubLabel: this.cityName(this.home), // Split stays the hub; a faculty is only a filter
      hubSub: unit ? unitName : undefined,
      hubAria: unit ? t('hubAriaUnit', { unit: nm(unit.name) }) : t('hubAriaHome'),
      title: unit ? t(uniMode ? 'subUnitUni' : 'subUnit', { unit: nm(unit.name) }) : t('subHome'),
      lines,
      aligned: false,
      stationMode: uniMode ? 'uni' : 'country',
      complex: this.complexStations(),
      selectedUnit: unit?.id,
      counts: { lines: lines.filter((l) => !l.empty).length, stations: stationCount },
    };
  }

  private uniStation(i: Institution, key: string, column?: number): HubStation {
    const n = this.byPartner.get(i.id)?.length ?? 0;
    const c = this.country.get(i.country);
    return {
      key,
      kind: 'uni',
      refId: i.id,
      label: this.uniLabel(i),
      count: n,
      eu: c?.eu ?? true,
      column,
      aria: t('stationUni', { name: this.uniName(i), city: this.cityName(i), country: c ? nm(c.name) : i.country, n: plural(n, 'agreement') }),
    };
  }

  private countryHub(code: string, unit?: Institution): HubData {
    const c = this.country.get(code)!;
    const ags = this.agreementsOf(unit?.id).filter((a) => this.inst.get(a.b)?.country === code);
    // columns: universities with most UNIST units first (interchanges near the hub)
    const unitsPerUni = new Map<string, Set<string>>();
    for (const a of ags) {
      if (!unitsPerUni.has(a.b)) unitsPerUni.set(a.b, new Set());
      unitsPerUni.get(a.b)!.add(a.a);
    }
    const unis = [...unitsPerUni.keys()]
      .map((id) => this.inst.get(id)!)
      .sort(
        (x, y) =>
          unitsPerUni.get(y.id)!.size - unitsPerUni.get(x.id)!.size ||
          (this.byPartner.get(y.id)?.length ?? 0) - (this.byPartner.get(x.id)?.length ?? 0) ||
          this.uniLabel(x).localeCompare(this.uniLabel(y)),
      );
    const col = new Map(unis.map((u, i) => [u.id, i]));
    const order = [this.homeId, ...this.units.map((u) => u.id)];
    const unitIds = [...new Set(ags.map((a) => a.a))].sort(
      (x, y) => (x === this.homeId ? 1 : 0) - (y === this.homeId ? 1 : 0) || order.indexOf(x) - order.indexOf(y),
    );
    const lines: HubLine[] = unitIds.map((uid) => {
      const uniIds = [...new Set(ags.filter((a) => a.a === uid).map((a) => a.b))].sort((x, y) => col.get(x)! - col.get(y)!);
      return {
        id: uid,
        name: uid === this.homeId ? t('shared') : this.unitShort(uid),
        color: this.unitColor(uid),
        stations: uniIds.map((id) => this.uniStation(this.inst.get(id)!, `uni:${id}@${uid}`, col.get(id))),
      };
    });
    const cname = nm(c.name);
    const unitName = unit ? unit.short ?? nm(unit.name) : '';
    return {
      kind: 'country',
      key: unit ? `country:${code}|${this.slugOf(unit.id)}` : `country:${code}`,
      baseKey: unit ? `country:${code}|${this.slugOf(unit.id)}` : `country:${code}`,
      hubLabel: this.countryLabel(code, true),
      hubSub: unit ? unitName : plural(unis.length, 'university'),
      hubEu: c.eu,
      hubAria: t('hubAriaCountry', { country: cname }),
      title: unit ? t('subCountryUnit', { country: cname, unit: nm(unit.name) }) : t('subCountry', { country: cname }),
      lines,
      aligned: true,
      stationMode: 'uni',
      complex: [],
      selectedUnit: unit?.id,
      stub: {
        label: unit ? `${unitName} · ${this.cityName(this.home)}` : this.cityName(this.home),
        aria: t('stubAria', { target: unit ? `${unitName}, ${this.cityName(this.home)}` : this.cityName(this.home) }),
      },
      empty: lines.length ? undefined : unit ? t('emptyCombo', { unit: unitName, country: cname }) : t('emptyGeneric'),
      counts: { lines: lines.length, stations: unis.length },
    };
  }

  // ---------------------------------------------------------------- search
  searchIndex(): SearchItem[] {
    const items: SearchItem[] = [];
    const usedCountries = new Set(this.partners.map((p) => p.country));
    for (const c of this.data.countries) {
      if (!usedCountries.has(c.code)) continue;
      const n = this.partners.filter((p) => p.country === c.code).length;
      items.push({ type: 'country', id: c.code, label: nm(c.name), sub: plural(n, 'partnerUni'), hay: norm([c.name.hr, c.name.en, c.code, dict('countryShort')[c.code] ?? ''].join(' ')) });
    }
    for (const u of this.units) {
      if (!this.byUnit.has(u.id)) continue;
      items.push({ type: 'unit', id: u.id, label: `${u.short ? u.short + ' – ' : ''}${nm(u.name)}`, sub: plural(this.partnerCount(u.id), 'partnerUni'), hay: norm([u.short, u.name.hr, u.name.en].join(' ')) });
    }
    for (const p of this.partners) {
      items.push({
        type: 'uni',
        id: p.id,
        label: this.uniName(p),
        sub: `${this.cityName(p)}, ${this.countryLabel(p.country)}`,
        hay: norm([p.name.en, p.name.local ?? '', p.name.hr ?? '', p.short ?? '', p.city.en, p.city.hr ?? '', p.id].join(' ')),
      });
    }
    return items;
  }
}

export interface SearchItem {
  type: 'country' | 'unit' | 'uni';
  id: string;
  label: string;
  sub: string;
  hay: string;
}

/** Lowercase, strip diacritics, so "lodz" finds "Łódź" and "cesk" finds "Češka". */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/ł/g, 'l')
    .replace(/đ/g, 'd')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

function push<K, V>(m: Map<K, V[]>, k: K, v: V) {
  const arr = m.get(k);
  if (arr) arr.push(v);
  else m.set(k, [v]);
}
function countBy<T>(arr: T[], key: (t: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const x of arr) out[key(x)] = (out[key(x)] ?? 0) + 1;
  return out;
}

export async function loadModel(url: string, mode: Mode = 'agreements'): Promise<Model> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as ErasmusData;
  return new Model(data, mode);
}
