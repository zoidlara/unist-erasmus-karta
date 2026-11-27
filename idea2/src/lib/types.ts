// Mirrors docs/data-model.md
export type Lang = 'hr' | 'en';
export interface LocalName { hr?: string; en: string; local?: string }

export interface Region { id: string; name: { hr: string; en: string }; color: string; order: number }
export interface Country { code: string; name: { hr: string; en: string }; region: string; eu: boolean }
export interface Institution {
  id: string;
  parentId: string | null;
  name: LocalName;
  short?: string;
  city: { hr?: string; en: string };
  country: string;
  lat: number;
  lon: number;
  url?: string;
  ror?: string;
}
export type Level = 'BA' | 'MA' | 'PhD';
export type MobilityType = 'study' | 'traineeship' | 'staff-teaching' | 'staff-training';
export interface Agreement {
  id: string;
  a: string;
  b: string;
  fields: string[];
  levels: Level[];
  types: MobilityType[];
  places?: number;
  months?: number;
  validFrom?: string;
  validTo?: string;
  /** optional (docs/data-model.md "Optional later"): people who went, per calendar year, e.g. {"2022": 3} */
  mobilities?: Record<string, number>;
}
export interface ErasmusData {
  meta: { version: number; generated: string; source: string; homeId: string };
  regions: Region[];
  countries: Country[];
  institutions: Institution[];
  agreements: Agreement[];
}
