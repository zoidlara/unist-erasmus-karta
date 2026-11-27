// Types for docs/data-model.md plus the derived structures idea 3 needs.
import { geoDistance } from 'd3-geo';

export interface Name { hr?: string; en: string; local?: string }
export interface Region { id: string; name: Name; color: string; order: number }
export interface Country { code: string; name: Name; region: string; eu: boolean }
export interface Institution {
  id: string; parentId: string | null; name: Name; short?: string;
  city: Name; country: string; lat: number; lon: number; url?: string; ror?: string;
}
export type Level = 'BA' | 'MA' | 'PhD';
export type MobilityType = 'study' | 'traineeship' | 'staff-teaching' | 'staff-training';
export interface Agreement {
  id: string; a: string; b: string; fields: string[]; levels: Level[]; types: MobilityType[];
  places?: number; months?: number; validFrom?: string; validTo?: string;
}
export interface Dataset {
  meta: { version: number; generated: string; source: string; homeId: string };
  regions: Region[]; countries: Country[]; institutions: Institution[]; agreements: Agreement[];
}

export type UnitKind = 'fakultet' | 'akademija' | 'odjel' | 'sveuciliste';
export interface Unit {
  id: string; // institution id (HR SPLIT01 or a child)
  key: string; // short URL key: "fesb", "central"
  short: string; name: Name; kind: UnitKind;
  agreements: Agreement[];
  cityKeys: Set<string>;
}
export interface City {
  key: string; // "Bologna-IT"
  name: Name; country: Country; region: Region;
  lat: number; lon: number;
  partners: Institution[];
  agreements: Agreement[];
  distKm: number;
}
export interface Model {
  data: Dataset;
  home: Institution;
  units: Unit[]; // sorted by number of destinations desc, central last
  unitById: Map<string, Unit>;
  unitByKey: Map<string, Unit>;
  cities: City[]; // sorted by distance from Split
  cityByKey: Map<string, City>;
  cityOfInst: Map<string, City>;
  inst: Map<string, Institution>;
  country: Map<string, Country>;
  region: Map<string, Region>;
}

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/đ/g, 'd');

export function buildModel(data: Dataset): Model {
  const inst = new Map(data.institutions.map((i) => [i.id, i]));
  const country = new Map(data.countries.map((c) => [c.code, c]));
  const region = new Map(data.regions.map((r) => [r.id, r]));
  const home = inst.get(data.meta.homeId)!;

  // UNIST side: home + direct children.
  const homeIds = new Set([home.id, ...data.institutions.filter((i) => i.parentId === home.id).map((i) => i.id)]);
  const unitById = new Map<string, Unit>();
  for (const id of homeIds) {
    const i = inst.get(id)!;
    const kind: UnitKind = id === home.id ? 'sveuciliste'
      : /akademija/i.test(i.name.hr ?? i.name.en) ? 'akademija'
      : /odjel/i.test(i.name.hr ?? i.name.en) ? 'odjel' : 'fakultet';
    unitById.set(id, {
      id, key: id === home.id ? 'central' : (id.split('-').pop() ?? id).toLowerCase(),
      short: id === home.id ? 'UNIST' : i.short ?? i.name.en, name: i.name, kind, agreements: [], cityKeys: new Set(),
    });
  }

  const cityByKey = new Map<string, City>();
  const cityOfInst = new Map<string, City>();
  const split: [number, number] = [home.lon, home.lat];
  for (const ag of data.agreements) {
    const unit = unitById.get(ag.a);
    const partner = inst.get(ag.b);
    if (!unit || !partner) continue; // not a UNIST agreement; ignored in this view
    const key = `${slug(partner.city.en)}-${partner.country}`;
    let city = cityByKey.get(key);
    if (!city) {
      const c = country.get(partner.country)!;
      city = { key, name: partner.city, country: c, region: region.get(c.region)!, lat: 0, lon: 0, partners: [], agreements: [], distKm: 0 };
      cityByKey.set(key, city);
    }
    if (!city.partners.includes(partner)) city.partners.push(partner);
    city.agreements.push(ag);
    cityOfInst.set(partner.id, city);
    unit.agreements.push(ag);
    unit.cityKeys.add(key);
  }
  for (const c of cityByKey.values()) {
    c.lat = c.partners.reduce((s, p) => s + p.lat, 0) / c.partners.length;
    c.lon = c.partners.reduce((s, p) => s + p.lon, 0) / c.partners.length;
    c.distKm = geoDistance(split, [c.lon, c.lat]) * 6371;
    c.partners.sort((a, b) => a.name.en.localeCompare(b.name.en));
  }
  const cities = [...cityByKey.values()].sort((a, b) => a.distKm - b.distKm);
  const units = [...unitById.values()].filter((u) => u.agreements.length > 0)
    .sort((a, b) => (a.kind === 'sveuciliste' ? 1 : 0) - (b.kind === 'sveuciliste' ? 1 : 0) || b.cityKeys.size - a.cityKeys.size);
  return {
    data, home, units, unitById, unitByKey: new Map(units.map((u) => [u.key, u])),
    cities, cityByKey, cityOfInst, inst, country, region,
  };
}

/** Agreements of a city restricted to the selected units (empty set = all of UNIST). */
export function cityAgreements(c: City, units: Set<string>): Agreement[] {
  return units.size === 0 ? c.agreements : c.agreements.filter((a) => units.has(a.a));
}

/** Darken light region colours so arcs keep contrast on the pale land. */
export function inkFor(hex: string, amount = 0.32): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum < 0.6) return hex;
  r = Math.round(r * (1 - amount)); g = Math.round(g * (1 - amount)); b = Math.round(b * (1 - amount));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
