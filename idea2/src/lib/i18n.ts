// UI strings. Croatian is complete; English is prepared (partly filled) so a lang switch can be added later.
import type { Lang, LocalName } from './types';

type Plural3 = [one: string, few: string, other: string];

const hr = {
  sourceLine: 'Erasmus+ sporazumi · Sveučilište u Splitu',
  sourceLineYears: 'Erasmus+ mobilnost · Sveučilište u Splitu · {period}',
  subHomeYears: '{period}: regije su linije, države su stanice',
  subUnitYears: '{period} · {unit}: regije su linije, države su stanice',
  subCountryYears: '{period} · {country}: fakulteti su linije, sveučilišta su stanice',
  subCountryUnitYears: '{period} · {country} · {unit}: sveučilišta su stanice',
  yearBarLabel: 'Godina',
  yearAll: 'Sve',
  yearAllTitle: 'Cijelo razdoblje {period}',
  play: 'Pokreni po godinama',
  pause: 'Zaustavi',
  legendCountsYears: 'broj = mobilnosti (osobe)',
  cardMobilities: 'Mobilnosti po godinama',
  cardMobilitiesTotal: 'Mobilnosti {period}',
  demoBadgeTitleYears: 'Izmišljene brojke mobilnosti za prototip. Sveučilišta i gradovi su stvarni, brojke nisu.',
  emptyYear: 'Nema mobilnosti {unit} u državi {country} ({period}).',
  allUnitsAriaYears: 'Svi fakulteti i odjeli, {n}',
  title: 'Linije iz Splita',
  subHome: 'Regije su linije, države su stanice',
  subHomeUni: 'Regije su linije, sveučilišta su stanice',
  subUnit: '{unit}: regije su linije, države su stanice',
  subUnitUni: '{unit}: regije su linije, sveučilišta su stanice',
  subCountry: '{country}: fakulteti su linije, sveučilišta su stanice',
  subCountryUnit: '{country} · {unit}: sveučilišta su stanice',
  demoBadge: 'Demo podaci',
  demoBadgeTitle: 'Izmišljeni sporazumi za prototip. Sveučilišta i gradovi su stvarni, sporazumi nisu.',
  crumbHome: 'Split',
  crumbNav: 'Put kroz mrežu',
  legendEu: 'EU',
  legendNonEu: 'izvan EU',
  legendInterchange: 'presjedanje (više fakulteta)',
  legendCountsHome: 'broj = partnerska sveučilišta',
  legendCountsUni: 'broj = sporazumi sa Splitom',
  zoomIn: 'Približi',
  zoomOut: 'Udalji',
  fit: 'Prikaži cijelu mrežu',
  faculties: 'Fakulteti',
  facultiesTitle: 'Fakulteti i odjeli',
  facultiesToggleOpen: 'Prikaži fakultete i odjele u Splitu',
  facultiesToggleClose: 'Sakrij fakultete i odjele',
  backToSplit: 'Natrag u Split',
  searchLabel: 'Traži sveučilište, grad, državu ili fakultet',
  searchPlaceholder: 'Traži sveučilište, grad, državu…',
  searchOpen: 'Otvori pretragu',
  searchClose: 'Zatvori pretragu',
  searchNone: 'Nema rezultata za „{q}“',
  typeCountry: 'država',
  typeUnit: 'fakultet',
  typeUni: 'sveučilište',
  close: 'Zatvori',
  cardAgreements: 'Sporazumi s UNIST-om',
  cardFields: 'Područja',
  cardLevels: 'Razine',
  cardPlaces: 'Mjesta',
  cardMonths: 'Trajanje',
  cardValid: 'Vrijedi',
  cardTypes: 'Vrste mobilnosti',
  cardWebsite: 'Web stranica sveučilišta',
  cardOffice: 'Međunarodna suradnja UNIST',
  cardOnlyUnit: 'Prikazano za {unit}',
  cardShowAll: 'prikaži sve',
  cardOtherUnits: 'Ostali fakulteti s ovim partnerom',
  months: '{n} mj.',
  perYear: '{n} god.',
  shared: 'Sveučilište (zajednički)',
  eu: 'EU',
  nonEu: 'izvan EU',
  loading: 'Učitavanje mreže…',
  loadError: 'Podaci se nisu mogli učitati.',
  retry: 'Pokušaj ponovno',
  emptyCombo: 'Nema partnera {unit} u državi {country}.',
  emptyGeneric: 'Ovdje nema linija.',
  skipIntro: 'Preskoči animaciju',
  hubAriaHome: 'Split, Sveučilište u Splitu, svi fakulteti',
  hubAriaUnit: 'Split, prikazano samo za {unit}. Pritisni za prikaz svih fakulteta.',
  allUnits: 'Svi',
  allUnitsAria: 'Svi fakulteti i odjeli, {n}',
  hubAriaCountry: '{country}, središte prikaza',
  stubAria: 'Natrag: {target}',
  stationCountry: '{name}, {n}, {eu}',
  stationUni: '{name}, {city}, {country}, {n}',
  stationUnit: '{name}, {n}',
  announceHub: 'Prikaz: {title}. {lines}, {stations}.',
  mapLabel: 'Shematska karta Erasmus+ veza Sveučilišta u Splitu',
  levels: { BA: 'preddiplomski', MA: 'diplomski', PhD: 'doktorski' } as Record<string, string>,
  types: {
    study: 'studij',
    traineeship: 'stručna praksa',
    'staff-teaching': 'nastava (osoblje)',
    'staff-training': 'usavršavanje (osoblje)',
  } as Record<string, string>,
  plural: {
    university: ['sveučilište', 'sveučilišta', 'sveučilišta'] as Plural3,
    partnerUni: ['partnersko sveučilište', 'partnerska sveučilišta', 'partnerskih sveučilišta'] as Plural3,
    agreement: ['sporazum', 'sporazuma', 'sporazuma'] as Plural3,
    line: ['linija', 'linije', 'linija'] as Plural3,
    station: ['stanica', 'stanice', 'stanica'] as Plural3,
    place: ['mjesto', 'mjesta', 'mjesta'] as Plural3,
    mobility: ['mobilnost', 'mobilnosti', 'mobilnosti'] as Plural3,
  },
  // short station labels for long country names
  countryShort: {
    GB: 'UK',
    BA: 'BiH',
    US: 'SAD',
    KR: 'J. Koreja',
    MK: 'Sj. Makedonija',
  } as Record<string, string>,
};

type Dict = typeof hr;

// English: prepared, partially filled. Missing keys fall back to Croatian.
const en: Partial<Dict> = {
  sourceLine: 'Erasmus+ agreements · University of Split',
  title: 'Lines from Split',
  subHome: 'Regions are lines, countries are stations',
  demoBadge: 'Demo data',
  crumbHome: 'Split',
  legendEu: 'EU',
  legendNonEu: 'non-EU',
};

const dicts: Record<Lang, Partial<Dict>> = { hr, en };
let lang: Lang = 'hr';

export function setLang(l: Lang) {
  lang = l;
}
export function getLang(): Lang {
  return lang;
}

type StringKeys = { [K in keyof Dict]: Dict[K] extends string ? K : never }[keyof Dict];

export function t(key: StringKeys, vars: Record<string, string | number> = {}): string {
  const s = (dicts[lang][key] ?? hr[key]) as string;
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

export function dict<K extends keyof Dict>(key: K): Dict[K] {
  return (dicts[lang][key] ?? hr[key]) as Dict[K];
}

const pr = new Intl.PluralRules('hr');
/** "5 sporazuma", "2 sporazuma", "1 sporazum", "21 sporazum" */
export function plural(n: number, key: keyof Dict['plural']): string {
  const forms = dict('plural')[key];
  const cat = pr.select(n);
  const form = cat === 'one' ? forms[0] : cat === 'few' ? forms[1] : forms[2];
  return `${n} ${form}`;
}

/** Pick the display name of an institution / region / country in the current language. */
export function nm(n: LocalName | { hr: string; en: string }): string {
  if (lang === 'hr') return n.hr ?? n.en;
  return n.en;
}

// ISCED-F 2013 narrow/detailed fields used in the data (Croatian names)
export const ISCED_HR: Record<string, string> = {
  '0113': 'Obrazovanje učitelja',
  '0212': 'Dizajn',
  '0213': 'Likovne umjetnosti',
  '0215': 'Glazba i izvedbene umjetnosti',
  '0221': 'Religija i teologija',
  '0222': 'Povijest i arheologija',
  '0223': 'Filozofija i etika',
  '0231': 'Usvajanje jezika',
  '0232': 'Književnost i lingvistika',
  '0311': 'Ekonomija',
  '0313': 'Psihologija',
  '0314': 'Sociologija i kulturalni studiji',
  '0410': 'Poslovanje i administracija',
  '0413': 'Menadžment i administracija',
  '0421': 'Pravo',
  '0511': 'Biologija',
  '0521': 'Znanosti o okolišu',
  '0531': 'Kemija',
  '0533': 'Fizika',
  '0541': 'Matematika',
  '0612': 'Baze podataka i mreže',
  '0613': 'Razvoj softvera i aplikacija',
  '0711': 'Kemijsko inženjerstvo',
  '0713': 'Elektrotehnika i energetika',
  '0714': 'Elektronika i automatizacija',
  '0715': 'Strojarstvo',
  '0716': 'Brodogradnja i vozila',
  '0721': 'Prehrambena tehnologija',
  '0731': 'Arhitektura i urbanizam',
  '0732': 'Građevinarstvo',
  '0831': 'Ribarstvo',
  '0911': 'Dentalna medicina',
  '0912': 'Medicina',
  '0913': 'Sestrinstvo',
  '0914': 'Medicinska dijagnostika',
  '0915': 'Terapija i rehabilitacija',
  '0916': 'Farmacija',
  '1014': 'Sport',
  '1015': 'Turizam i slobodno vrijeme',
  '1032': 'Zaštita osoba i imovine',
  '1041': 'Prometne usluge',
};

export function iscedName(code: string): string {
  return ISCED_HR[code] ?? `ISCED ${code}`;
}
