// UI strings. Only Croatian is filled in for the prototype; `en` is a typed
// stub so English can be added later without touching components.
export type Lang = 'hr' | 'en';

const hr = {
  title: 'Letovi iz Splita',
  subtitle: 'Erasmus+ sporazumi Sveučilišta u Splitu',
  demoBadge: 'Demo podaci',
  demoBadgeTitle: 'Izmišljeni sporazumi sa stvarnim sveučilištima i koordinatama. Samo za prototip.',
  searchPlaceholder: 'Traži grad, sveučilište, državu…',
  searchLabel: 'Pretraživanje',
  searchEmpty: 'Nema rezultata',
  kindCity: 'Grad',
  kindUni: 'Sveučilište',
  kindCountry: 'Država',
  kindUnit: 'Sastavnica UNIST-a',
  hubName: 'Split',
  hubInst: 'Sveučilište u Splitu',
  unitsHeading: 'Sastavnice u Splitu',
  unitsHint: 'Odaberite jednu ili više za filtriranje',
  allUnits: 'Cijeli UNIST',
  central: 'Sveučilište (zajednički)',
  kind_fakultet: 'Fakultet',
  kind_akademija: 'Akademija',
  kind_odjel: 'Odjel',
  kind_sveuciliste: 'Sveučilište',
  destCount: 'odredišta',
  destinationsHeading: 'Odredišta',
  sortByCount: 'Po broju',
  sortByCountry: 'Po državi',
  back: 'Natrag na popis',
  close: 'Zatvori',
  eu: 'EU',
  nonEu: 'izvan EU',
  region: 'Regija',
  fields: 'Područja',
  levels: 'Razine',
  places: 'Mjesta',
  months: 'Trajanje',
  monthsUnit: 'mj.',
  validity: 'Vrijedi',
  types: 'Vrste mobilnosti',
  website: 'Mrežna stranica',
  departure: 'Polazište',
  tabUnits: 'Sastavnice',
  tabDest: 'Odredišta',
  clearFilter: 'Poništi',
  removeFilter: 'Ukloni filtar',
  backToList: 'Sva odredišta',
  links: 'Koje sastavnice vode ovamo',
  linksHint: 'Lijevo sastavnice UNIST-a, desno partnerska sveučilišta u ovom gradu.',
  partnersHeading: 'Partnerska sveučilišta',
  distance: 'udaljenost',
  kmUnit: 'km',
  erasmusCode: 'Erasmus kod',
  heldBy: 'Sporazum drži',
  filteredFor: 'Prikazano za',
  showAll: 'prikaži sve',
  zoomIn: 'Povećaj',
  zoomOut: 'Smanji',
  fit: 'Prikaži sve rute',
  linesLabel: 'Prikaz ruta',
  linesBundle: 'Po državama',
  linesDirect: 'Izravno',
  legendEu: 'EU',
  legendNonEu: 'izvan EU',
  offMapTitle: 'Izvan karte – klik za prikaz',
  mapLabel: 'Karta Erasmus+ veza iz Splita',
  noDestinations: 'Odabrane sastavnice nemaju sporazuma.',
  sharedBy: 'zajedničko za',
  selected: 'odabrano',
  dragHandle: 'Povucite za veći prikaz',
  loading: 'Učitavanje karte…',
  loadError: 'Karta se nije mogla učitati.',
  level_BA: 'preddiplomski',
  level_MA: 'diplomski',
  level_PhD: 'doktorski',
  type_study: 'studij',
  type_traineeship: 'stručna praksa',
  'type_staff-teaching': 'nastava (osoblje)',
  'type_staff-training': 'usavršavanje (osoblje)',
  // plural forms: [one, few, other] (Intl.PluralRules 'hr')
  p_city: ['grad', 'grada', 'gradova'],
  p_partner: ['partner', 'partnera', 'partnera'],
  p_uni: ['sveučilište', 'sveučilišta', 'sveučilišta'],
  p_agreement: ['sporazum', 'sporazuma', 'sporazuma'],
  p_country: ['država', 'države', 'država'],
  p_unit: ['sastavnica', 'sastavnice', 'sastavnica'],
  p_dest: ['odredište', 'odredišta', 'odredišta'],
};

export type Dict = typeof hr;
const en: Partial<Dict> = {
  title: 'Flights from Split',
  demoBadge: 'Demo data',
  // TODO: fill in the rest when English is added.
};
const dicts: Record<Lang, Partial<Dict>> = { hr, en };

let lang: Lang = 'hr';
export const setLang = (l: Lang) => (lang = l);
export const getLang = () => lang;

type StrKey = { [K in keyof Dict]: Dict[K] extends string ? K : never }[keyof Dict];
type PluralKey = { [K in keyof Dict]: Dict[K] extends string[] ? K : never }[keyof Dict];

export function t(key: StrKey | string): string {
  const v = (dicts[lang] as Record<string, unknown>)[key] ?? (hr as Record<string, unknown>)[key];
  return typeof v === 'string' ? v : key;
}

const rules = new Map<Lang, Intl.PluralRules>();
/** The plural form alone, without the number ("gradova"). */
export function pluralWord(n: number, key: PluralKey): string {
  return plural(n, key).replace(/^\S+\s/, '');
}

export function plural(n: number, key: PluralKey): string {
  const forms = (dicts[lang][key] ?? hr[key]) as string[];
  if (!rules.has(lang)) rules.set(lang, new Intl.PluralRules(lang));
  const cat = rules.get(lang)!.select(n);
  const form = cat === 'one' ? forms[0] : cat === 'few' ? forms[1] : forms[2];
  return `${n} ${form}`;
}

/** Pick the current-language variant of a {hr?, en, local?} name. */
export function nm(n: { hr?: string; en: string } | undefined): string {
  if (!n) return '';
  return (lang === 'hr' ? n.hr : undefined) ?? n.en;
}

// ISCED-F 2013 detailed fields used in the mock data.
export const ISCED: Record<string, { hr: string; en: string }> = {
  '0011': { hr: 'Opći programi', en: 'Basic programmes' },
  '0031': { hr: 'Osobne vještine i razvoj', en: 'Personal skills and development' },
  '0111': { hr: 'Znanost o obrazovanju', en: 'Education science' },
  '0211': { hr: 'Audiovizualne tehnike i mediji', en: 'Audio-visual techniques and media production' },
  '0212': { hr: 'Dizajn', en: 'Fashion, interior and industrial design' },
  '0213': { hr: 'Likovne umjetnosti', en: 'Fine arts' },
  '0215': { hr: 'Glazba i izvedbene umjetnosti', en: 'Music and performing arts' },
  '0221': { hr: 'Religija i teologija', en: 'Religion and theology' },
  '0222': { hr: 'Povijest i arheologija', en: 'History and archaeology' },
  '0231': { hr: 'Usvajanje jezika', en: 'Language acquisition' },
  '0232': { hr: 'Književnost i lingvistika', en: 'Literature and linguistics' },
  '0311': { hr: 'Ekonomija', en: 'Economics' },
  '0313': { hr: 'Psihologija', en: 'Psychology' },
  '0410': { hr: 'Poslovanje i administracija', en: 'Business and administration' },
  '0411': { hr: 'Računovodstvo i porezi', en: 'Accounting and taxation' },
  '0413': { hr: 'Menadžment', en: 'Management and administration' },
  '0421': { hr: 'Pravo', en: 'Law' },
  '0511': { hr: 'Biologija', en: 'Biology' },
  '0531': { hr: 'Kemija', en: 'Chemistry' },
  '0532': { hr: 'Znanosti o Zemlji', en: 'Earth sciences' },
  '0533': { hr: 'Fizika', en: 'Physics' },
  '0541': { hr: 'Matematika', en: 'Mathematics' },
  '0588': { hr: 'Interdisciplinarne prirodne znanosti', en: 'Inter-disciplinary natural sciences' },
  '0612': { hr: 'Baze podataka i mreže', en: 'Database and network design' },
  '0613': { hr: 'Razvoj softvera', en: 'Software and applications development' },
  '0711': { hr: 'Kemijsko inženjerstvo', en: 'Chemical engineering and processes' },
  '0714': { hr: 'Elektronika i automatizacija', en: 'Electronics and automation' },
  '0715': { hr: 'Strojarstvo', en: 'Mechanics and metal trades' },
  '0716': { hr: 'Vozila, brodovi i zrakoplovi', en: 'Motor vehicles, ships and aircraft' },
  '0721': { hr: 'Prehrambena tehnologija', en: 'Food processing' },
  '0731': { hr: 'Arhitektura i urbanizam', en: 'Architecture and town planning' },
  '0732': { hr: 'Građevinarstvo', en: 'Building and civil engineering' },
  '0911': { hr: 'Dentalna medicina', en: 'Dental studies' },
  '0912': { hr: 'Medicina', en: 'Medicine' },
  '0913': { hr: 'Sestrinstvo i primaljstvo', en: 'Nursing and midwifery' },
  '0915': { hr: 'Terapija i rehabilitacija', en: 'Therapy and rehabilitation' },
  '0916': { hr: 'Farmacija', en: 'Pharmacy' },
  '0988': { hr: 'Interdisciplinarni programi zdravstva i skrbi', en: 'Inter-disciplinary health and welfare' },
  '1014': { hr: 'Sport', en: 'Sports' },
  '1015': { hr: 'Turizam i slobodno vrijeme', en: 'Travel, tourism and leisure' },
  '1041': { hr: 'Transportne usluge', en: 'Transport services' },
};
export const isced = (code: string) => (ISCED[code] ? nm(ISCED[code]) : code);
