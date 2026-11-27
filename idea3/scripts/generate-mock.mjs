// Seeded, reproducible mock data for the idea 3 prototype.
// Writes idea3/data/erasmus-mock.json following docs/data-model.md.
// Run: npm run mock            (same seed → byte-identical output)
//      SEED=42 npm run mock    (different but still reproducible)
//
// Partner universities and their coordinates are real; Erasmus codes are
// plausible but NOT verified; agreements, fields and places are invented.
import { writeFileSync } from 'node:fs';

const SEED = Number(process.env.SEED ?? 20261126);
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(SEED);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
function weighted(items, w) {
  const total = items.reduce((s, it) => s + w(it), 0);
  let r = rnd() * total;
  for (const it of items) { r -= w(it); if (r <= 0) return it; }
  return items[items.length - 1];
}
function sampleSome(arr, k) {
  const a = [...arr]; const out = [];
  while (out.length < k && a.length) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]);
  return out;
}

// ── Regions (same 6 lines/colours as idea 2 §6) ───────────────────────────
const regions = [
  { id: 'mediteran', name: { hr: 'Mediteran', en: 'Mediterranean' }, color: '#0B5FAA', order: 1 },
  { id: 'srednja', name: { hr: 'Srednja Europa', en: 'Central Europe' }, color: '#4F86BF', order: 2 },
  { id: 'zapadna', name: { hr: 'Zapadna Europa', en: 'Western Europe' }, color: '#A9CBE6', order: 3 },
  { id: 'sjever', name: { hr: 'Sjever i Baltik', en: 'North & Baltic' }, color: '#3FB27F', order: 4 },
  { id: 'jugoistok', name: { hr: 'Jugoistok i istok', en: 'South-East & East' }, color: '#C8B99A', order: 5 },
  { id: 'svijet', name: { hr: 'Ostatak svijeta', en: 'Rest of the world' }, color: '#F06FA8', order: 6 },
];

// ── Countries: code, hr, en, region, eu ───────────────────────────────────
const C = (code, hr, en, region, eu) => ({ code, name: { hr, en }, region, eu });
const countries = [
  C('IT', 'Italija', 'Italy', 'mediteran', true),
  C('MT', 'Malta', 'Malta', 'mediteran', true),
  C('GR', 'Grčka', 'Greece', 'mediteran', true),
  C('ES', 'Španjolska', 'Spain', 'mediteran', true),
  C('CY', 'Cipar', 'Cyprus', 'mediteran', true),
  C('PT', 'Portugal', 'Portugal', 'mediteran', true),
  C('SI', 'Slovenija', 'Slovenia', 'srednja', true),
  C('HU', 'Mađarska', 'Hungary', 'srednja', true),
  C('SK', 'Slovačka', 'Slovakia', 'srednja', true),
  C('AT', 'Austrija', 'Austria', 'srednja', true),
  C('CZ', 'Češka', 'Czechia', 'srednja', true),
  C('CH', 'Švicarska', 'Switzerland', 'srednja', false),
  C('PL', 'Poljska', 'Poland', 'srednja', true),
  C('DE', 'Njemačka', 'Germany', 'srednja', true),
  C('BE', 'Belgija', 'Belgium', 'zapadna', true),
  C('FR', 'Francuska', 'France', 'zapadna', true),
  C('NL', 'Nizozemska', 'Netherlands', 'zapadna', true),
  C('GB', 'Ujedinjeno Kraljevstvo', 'United Kingdom', 'zapadna', false),
  C('IE', 'Irska', 'Ireland', 'zapadna', true),
  C('DK', 'Danska', 'Denmark', 'sjever', true),
  C('LT', 'Litva', 'Lithuania', 'sjever', true),
  C('LV', 'Latvija', 'Latvia', 'sjever', true),
  C('SE', 'Švedska', 'Sweden', 'sjever', true),
  C('EE', 'Estonija', 'Estonia', 'sjever', true),
  C('NO', 'Norveška', 'Norway', 'sjever', false),
  C('FI', 'Finska', 'Finland', 'sjever', true),
  C('IS', 'Island', 'Iceland', 'sjever', false),
  C('BA', 'Bosna i Hercegovina', 'Bosnia and Herzegovina', 'jugoistok', false),
  C('ME', 'Crna Gora', 'Montenegro', 'jugoistok', false),
  C('RS', 'Srbija', 'Serbia', 'jugoistok', false),
  C('AL', 'Albanija', 'Albania', 'jugoistok', false),
  C('MK', 'Sjeverna Makedonija', 'North Macedonia', 'jugoistok', false),
  C('BG', 'Bugarska', 'Bulgaria', 'jugoistok', true),
  C('RO', 'Rumunjska', 'Romania', 'jugoistok', true),
  C('UA', 'Ukrajina', 'Ukraine', 'jugoistok', false),
  C('TR', 'Turska', 'Türkiye', 'jugoistok', false),
  C('GE', 'Gruzija', 'Georgia', 'jugoistok', false),
  C('US', 'SAD', 'United States', 'svijet', false),
  C('CA', 'Kanada', 'Canada', 'svijet', false),
  C('JP', 'Japan', 'Japan', 'svijet', false),
  C('KR', 'Južna Koreja', 'South Korea', 'svijet', false),
  C('AU', 'Australija', 'Australia', 'svijet', false),
  C('MA', 'Maroko', 'Morocco', 'svijet', false),
  C('JO', 'Jordan', 'Jordan', 'svijet', false),
];

// ── UNIST and its units ───────────────────────────────────────────────────
// quota = target number of agreements; aff = affinity to partner types
// (g general, t technical, e economics, m medical/health, a arts)
const HOME = 'HR SPLIT01';
const SPLIT = { hr: 'Split', en: 'Split' };
const units = [
  { id: 'fesb', short: 'FESB', hr: 'Fakultet elektrotehnike, strojarstva i brodogradnje', en: 'Faculty of Electrical Engineering, Mechanical Engineering and Naval Architecture', lat: 43.5113, lon: 16.4686, quota: 44, aff: { t: 5, g: 1.5 }, fields: ['0714', '0613', '0715', '0716'] },
  { id: 'efst', short: 'EFST', hr: 'Ekonomski fakultet', en: 'Faculty of Economics, Business and Tourism', lat: 43.5106, lon: 16.4676, quota: 38, aff: { e: 5, g: 2 }, fields: ['0311', '0413', '0410', '1015'] },
  { id: 'ffst', short: 'FFST', hr: 'Filozofski fakultet', en: 'Faculty of Humanities and Social Sciences', lat: 43.5085, lon: 16.4652, quota: 30, aff: { g: 4 }, fields: ['0231', '0232', '0222', '0313', '0111'] },
  { id: 'pmfst', short: 'PMFST', hr: 'Prirodoslovno-matematički fakultet', en: 'Faculty of Science', lat: 43.5081, lon: 16.4688, quota: 20, aff: { g: 3, t: 2 }, fields: ['0533', '0541', '0511', '0613'] },
  { id: 'mefst', short: 'MEFST', hr: 'Medicinski fakultet', en: 'School of Medicine', lat: 43.5042, lon: 16.4584, quota: 16, aff: { g: 3, m: 5 }, fields: ['0912', '0911', '0916'] },
  { id: 'fgag', short: 'FGAG', hr: 'Fakultet građevinarstva, arhitekture i geodezije', en: 'Faculty of Civil Engineering, Architecture and Geodesy', lat: 43.5103, lon: 16.4693, quota: 14, aff: { t: 5, g: 1 }, fields: ['0732', '0731', '0532'] },
  { id: 'umas', short: 'UMAS', hr: 'Umjetnička akademija', en: 'Arts Academy', lat: 43.5079, lon: 16.4402, quota: 12, aff: { a: 6, g: 1.5 }, fields: ['0213', '0215', '0212', '0211'] },
  { id: 'ktf', short: 'KTF', hr: 'Kemijsko-tehnološki fakultet', en: 'Faculty of Chemistry and Technology', lat: 43.5110, lon: 16.4698, quota: 12, aff: { t: 4, g: 1.5 }, fields: ['0711', '0721', '0531'] },
  { id: 'pravst', short: 'PFST', hr: 'Pravni fakultet', en: 'Faculty of Law', lat: 43.5089, lon: 16.4676, quota: 12, aff: { g: 4, e: 1 }, fields: ['0421'] },
  { id: 'pfst', short: 'Pomorski', hr: 'Pomorski fakultet', en: 'Faculty of Maritime Studies', lat: 43.5061, lon: 16.4372, quota: 9, aff: { t: 4, g: 1 }, fields: ['1041', '0716'] },
  { id: 'kifst', short: 'KIFST', hr: 'Kineziološki fakultet', en: 'Faculty of Kinesiology', lat: 43.5097, lon: 16.4663, quota: 8, aff: { g: 3, m: 1 }, fields: ['1014'] },
  { id: 'kbf', short: 'KBF', hr: 'Katolički bogoslovni fakultet', en: 'Catholic Faculty of Theology', lat: 43.5141, lon: 16.4397, quota: 6, aff: { g: 4 }, fields: ['0221'] },
  { id: 'ozs', short: 'OZS', hr: 'Sveučilišni odjel zdravstvenih studija', en: 'University Department of Health Studies', lat: 43.5048, lon: 16.4591, quota: 4, aff: { m: 4, g: 1 }, fields: ['0913', '0915'] },
  { id: 'ofz', short: 'OFZ', hr: 'Sveučilišni odjel za forenzične znanosti', en: 'University Department of Forensic Sciences', lat: 43.5084, lon: 16.4693, quota: 3, aff: { g: 3, m: 1 }, fields: ['0588', '0531'] },
  { id: 'oss', short: 'OSS', hr: 'Sveučilišni odjel za stručne studije', en: 'University Department of Professional Studies', lat: 43.5112, lon: 16.4710, quota: 3, aff: { e: 3, t: 2 }, fields: ['0411', '0612', '0715'] },
];
// agreements signed at university level ("Sveučilište (zajednički)")
const CENTRAL_QUOTA = 18;
const CENTRAL_FIELDS = ['0031', '0988', '0011'];

// ── Partner universities (real, with real coordinates) ────────────────────
// [id, name.en, name.local|null, city.en, city.hr|null, country, lat, lon, type, url host]
const P = [
  // Italy
  ['I MILANO02', 'Politecnico di Milano', null, 'Milan', 'Milano', 'IT', 45.4781, 9.2273, 't', 'polimi.it'],
  ['I MILANO01', 'University of Milan', 'Università degli Studi di Milano', 'Milan', 'Milano', 'IT', 45.4602, 9.1946, 'g', 'unimi.it'],
  ['I MILANO16', 'University of Milano-Bicocca', 'Università degli Studi di Milano-Bicocca', 'Milan', 'Milano', 'IT', 45.5138, 9.2110, 'g', 'unimib.it'],
  ['I ROMA01', 'Sapienza University of Rome', 'Sapienza Università di Roma', 'Rome', 'Rim', 'IT', 41.9029, 12.5145, 'g', 'uniroma1.it'],
  ['I ROMA06', 'University of Rome Tor Vergata', 'Università degli Studi di Roma Tor Vergata', 'Rome', 'Rim', 'IT', 41.8536, 12.6046, 'm', 'uniroma2.it'],
  ['I ROMA16', 'Roma Tre University', 'Università degli Studi Roma Tre', 'Rome', 'Rim', 'IT', 41.8634, 12.4790, 'g', 'uniroma3.it'],
  ['I BOLOGNA01', 'University of Bologna', 'Alma Mater Studiorum – Università di Bologna', 'Bologna', null, 'IT', 44.4963, 11.3527, 'g', 'unibo.it'],
  ['I PADOVA01', 'University of Padua', 'Università degli Studi di Padova', 'Padua', 'Padova', 'IT', 45.4064, 11.8768, 'g', 'unipd.it'],
  ['I TRIESTE01', 'University of Trieste', 'Università degli Studi di Trieste', 'Trieste', 'Trst', 'IT', 45.6582, 13.7944, 'g', 'units.it'],
  ['I BARI01', 'University of Bari Aldo Moro', 'Università degli Studi di Bari Aldo Moro', 'Bari', null, 'IT', 41.1209, 16.8696, 'g', 'uniba.it'],
  ['I ANCONA01', 'Marche Polytechnic University', 'Università Politecnica delle Marche', 'Ancona', 'Ankona', 'IT', 43.5869, 13.5160, 't', 'univpm.it'],
  ['I NAPOLI01', 'University of Naples Federico II', 'Università degli Studi di Napoli Federico II', 'Naples', 'Napulj', 'IT', 40.8448, 14.2576, 'g', 'unina.it'],
  ['I TORINO02', 'Polytechnic University of Turin', 'Politecnico di Torino', 'Turin', 'Torino', 'IT', 45.0625, 7.6622, 't', 'polito.it'],
  ['I FIRENZE01', 'University of Florence', 'Università degli Studi di Firenze', 'Florence', 'Firenca', 'IT', 43.7778, 11.2597, 'a', 'unifi.it'],
  // Malta, Cyprus
  ['MT MALTA01', 'University of Malta', 'L-Università ta\' Malta', 'Msida', null, 'MT', 35.9024, 14.4836, 'g', 'um.edu.mt'],
  ['CY NICOSIA01', 'University of Cyprus', 'Πανεπιστήμιο Κύπρου', 'Nicosia', 'Nikozija', 'CY', 35.1453, 33.4110, 'g', 'ucy.ac.cy'],
  // Greece
  ['G ATHINE01', 'National and Kapodistrian University of Athens', 'Εθνικό και Καποδιστριακό Πανεπιστήμιο Αθηνών', 'Athens', 'Atena', 'GR', 37.9680, 23.7790, 'g', 'uoa.gr'],
  ['G ATHINE02', 'National Technical University of Athens', 'Εθνικό Μετσόβιο Πολυτεχνείο', 'Athens', 'Atena', 'GR', 37.9785, 23.7830, 't', 'ntua.gr'],
  ['G THESSAL01', 'Aristotle University of Thessaloniki', 'Αριστοτέλειο Πανεπιστήμιο Θεσσαλονίκης', 'Thessaloniki', 'Solun', 'GR', 40.6301, 22.9563, 'g', 'auth.gr'],
  ['G KRITIS09', 'Technical University of Crete', 'Πολυτεχνείο Κρήτης', 'Chania', 'Hanija', 'GR', 35.5320, 24.0670, 't', 'tuc.gr'],
  // Spain
  ['E MADRID03', 'Complutense University of Madrid', 'Universidad Complutense de Madrid', 'Madrid', null, 'ES', 40.4479, -3.7287, 'g', 'ucm.es'],
  ['E MADRID05', 'Technical University of Madrid', 'Universidad Politécnica de Madrid', 'Madrid', null, 'ES', 40.4494, -3.7193, 't', 'upm.es'],
  ['E MADRID14', 'Charles III University of Madrid', 'Universidad Carlos III de Madrid', 'Madrid', null, 'ES', 40.3326, -3.7650, 'e', 'uc3m.es'],
  ['E MADRID04', 'Autonomous University of Madrid', 'Universidad Autónoma de Madrid', 'Madrid', null, 'ES', 40.5446, -3.6966, 'm', 'uam.es'],
  ['E BARCELO01', 'University of Barcelona', 'Universitat de Barcelona', 'Barcelona', null, 'ES', 41.3866, 2.1640, 'g', 'ub.edu'],
  ['E BARCELO03', 'Polytechnic University of Catalonia', 'Universitat Politècnica de Catalunya', 'Barcelona', null, 'ES', 41.3891, 2.1133, 't', 'upc.edu'],
  ['E BARCELO15', 'Pompeu Fabra University', 'Universitat Pompeu Fabra', 'Barcelona', null, 'ES', 41.3790, 2.1800, 'e', 'upf.edu'],
  ['E VALENCI01', 'University of Valencia', 'Universitat de València', 'Valencia', 'Valencija', 'ES', 39.4799, -0.3626, 'g', 'uv.es'],
  ['E VALENCI02', 'Polytechnic University of Valencia', 'Universitat Politècnica de València', 'Valencia', 'Valencija', 'ES', 39.4818, -0.3407, 't', 'upv.es'],
  ['E GRANADA01', 'University of Granada', 'Universidad de Granada', 'Granada', null, 'ES', 37.1847, -3.6011, 'g', 'ugr.es'],
  ['E LAS-PAL01', 'University of Las Palmas de Gran Canaria', 'Universidad de Las Palmas de Gran Canaria', 'Las Palmas', null, 'ES', 28.0726, -15.4520, 't', 'ulpgc.es'],
  // Portugal
  ['P LISBOA109', 'University of Lisbon', 'Universidade de Lisboa', 'Lisbon', 'Lisabon', 'PT', 38.7527, -9.1586, 'g', 'ulisboa.pt'],
  ['P LISBOA03', 'NOVA University Lisbon', 'Universidade NOVA de Lisboa', 'Lisbon', 'Lisabon', 'PT', 38.7330, -9.1590, 'e', 'unl.pt'],
  ['P LISBOA07', 'ISCTE – University Institute of Lisbon', 'ISCTE – Instituto Universitário de Lisboa', 'Lisbon', 'Lisabon', 'PT', 38.7487, -9.1534, 'e', 'iscte-iul.pt'],
  ['P PORTO02', 'University of Porto', 'Universidade do Porto', 'Porto', null, 'PT', 41.1470, -8.6155, 'g', 'up.pt'],
  ['P COIMBRA01', 'University of Coimbra', 'Universidade de Coimbra', 'Coimbra', null, 'PT', 40.2073, -8.4256, 'g', 'uc.pt'],
  // Slovenia
  ['SI LJUBLJA01', 'University of Ljubljana', 'Univerza v Ljubljani', 'Ljubljana', null, 'SI', 46.0490, 14.5040, 'g', 'uni-lj.si'],
  ['SI MARIBOR01', 'University of Maribor', 'Univerza v Mariboru', 'Maribor', null, 'SI', 46.5590, 15.6380, 't', 'um.si'],
  ['SI KOPER03', 'University of Primorska', 'Univerza na Primorskem', 'Koper', null, 'SI', 45.5450, 13.7300, 'g', 'upr.si'],
  // Hungary
  ['HU BUDAPES01', 'Eötvös Loránd University', 'Eötvös Loránd Tudományegyetem', 'Budapest', 'Budimpešta', 'HU', 47.4900, 19.0600, 'g', 'elte.hu'],
  ['HU BUDAPES02', 'Budapest University of Technology and Economics', 'Budapesti Műszaki és Gazdaságtudományi Egyetem', 'Budapest', 'Budimpešta', 'HU', 47.4810, 19.0560, 't', 'bme.hu'],
  ['HU PECS01', 'University of Pécs', 'Pécsi Tudományegyetem', 'Pécs', 'Pečuh', 'HU', 46.0760, 18.2280, 'm', 'pte.hu'],
  // Slovakia
  ['SK BRATISL02', 'Comenius University Bratislava', 'Univerzita Komenského v Bratislave', 'Bratislava', null, 'SK', 48.1440, 17.1140, 'g', 'uniba.sk'],
  ['SK KOSICE03', 'Technical University of Košice', 'Technická univerzita v Košiciach', 'Košice', null, 'SK', 48.7310, 21.2450, 't', 'tuke.sk'],
  // Austria
  ['A WIEN01', 'University of Vienna', 'Universität Wien', 'Vienna', 'Beč', 'AT', 48.2132, 16.3600, 'g', 'univie.ac.at'],
  ['A WIEN02', 'TU Wien', 'Technische Universität Wien', 'Vienna', 'Beč', 'AT', 48.1990, 16.3700, 't', 'tuwien.at'],
  ['A WIEN05', 'Vienna University of Economics and Business', 'Wirtschaftsuniversität Wien', 'Vienna', 'Beč', 'AT', 48.2130, 16.4080, 'e', 'wu.ac.at'],
  ['A GRAZ01', 'University of Graz', 'Karl-Franzens-Universität Graz', 'Graz', null, 'AT', 47.0778, 15.4497, 'g', 'uni-graz.at'],
  ['A GRAZ02', 'Graz University of Technology', 'Technische Universität Graz', 'Graz', null, 'AT', 47.0690, 15.4500, 't', 'tugraz.at'],
  // Czechia, Switzerland
  ['CZ PRAHA07', 'Charles University', 'Univerzita Karlova', 'Prague', 'Prag', 'CZ', 50.0880, 14.4040, 'g', 'cuni.cz'],
  ['CZ PRAHA10', 'Czech Technical University in Prague', 'České vysoké učení technické v Praze', 'Prague', 'Prag', 'CZ', 50.1030, 14.3910, 't', 'cvut.cz'],
  ['CZ BRNO05', 'Masaryk University', 'Masarykova univerzita', 'Brno', null, 'CZ', 49.1990, 16.6060, 'g', 'muni.cz'],
  ['CH ZURICH01', 'University of Zurich', 'Universität Zürich', 'Zurich', 'Zürich', 'CH', 47.3744, 8.5510, 'g', 'uzh.ch'],
  // Poland
  ['PL KRAKOW01', 'Jagiellonian University', 'Uniwersytet Jagielloński', 'Kraków', 'Krakov', 'PL', 50.0610, 19.9330, 'g', 'uj.edu.pl'],
  ['PL KRAKOW02', 'AGH University of Krakow', 'Akademia Górniczo-Hutnicza im. Stanisława Staszica w Krakowie', 'Kraków', 'Krakov', 'PL', 50.0650, 19.9230, 't', 'agh.edu.pl'],
  ['PL KRAKOW04', 'Krakow University of Economics', 'Uniwersytet Ekonomiczny w Krakowie', 'Kraków', 'Krakov', 'PL', 50.0690, 19.9550, 'e', 'uek.krakow.pl'],
  ['PL WARSZAW01', 'University of Warsaw', 'Uniwersytet Warszawski', 'Warsaw', 'Varšava', 'PL', 52.2400, 21.0190, 'g', 'uw.edu.pl'],
  ['PL WARSZAW02', 'Warsaw University of Technology', 'Politechnika Warszawska', 'Warsaw', 'Varšava', 'PL', 52.2210, 21.0100, 't', 'pw.edu.pl'],
  ['PL WROCLAW01', 'University of Wrocław', 'Uniwersytet Wrocławski', 'Wrocław', null, 'PL', 51.1140, 17.0340, 'g', 'uwr.edu.pl'],
  ['PL GDANSK01', 'University of Gdańsk', 'Uniwersytet Gdański', 'Gdańsk', 'Gdanjsk', 'PL', 54.3960, 18.5730, 'g', 'ug.edu.pl'],
  ['PL GDANSK02', 'Gdańsk University of Technology', 'Politechnika Gdańska', 'Gdańsk', 'Gdanjsk', 'PL', 54.3710, 18.6190, 't', 'pg.edu.pl'],
  // Germany
  ['D MUNCHEN02', 'Technical University of Munich', 'Technische Universität München', 'Munich', 'München', 'DE', 48.1497, 11.5679, 't', 'tum.de'],
  ['D MUNCHEN01', 'LMU Munich', 'Ludwig-Maximilians-Universität München', 'Munich', 'München', 'DE', 48.1508, 11.5803, 'g', 'lmu.de'],
  ['D BERLIN01', 'Freie Universität Berlin', null, 'Berlin', null, 'DE', 52.4530, 13.2900, 'g', 'fu-berlin.de'],
  ['D BERLIN13', 'Humboldt University of Berlin', 'Humboldt-Universität zu Berlin', 'Berlin', null, 'DE', 52.5180, 13.3930, 'g', 'hu-berlin.de'],
  ['D BONN01', 'University of Bonn', 'Rheinische Friedrich-Wilhelms-Universität Bonn', 'Bonn', null, 'DE', 50.7339, 7.1022, 'g', 'uni-bonn.de'],
  ['D HEIDELB01', 'Heidelberg University', 'Ruprecht-Karls-Universität Heidelberg', 'Heidelberg', null, 'DE', 49.4100, 8.7060, 'm', 'uni-heidelberg.de'],
  ['D HAMBURG01', 'University of Hamburg', 'Universität Hamburg', 'Hamburg', null, 'DE', 53.5670, 9.9840, 'g', 'uni-hamburg.de'],
  // Belgium
  ['B LEUVEN01', 'KU Leuven', null, 'Leuven', null, 'BE', 50.8770, 4.7000, 'g', 'kuleuven.be'],
  ['B GENT01', 'Ghent University', 'Universiteit Gent', 'Ghent', 'Gent', 'BE', 51.0470, 3.7280, 'g', 'ugent.be'],
  ['B BRUXEL04', 'Université libre de Bruxelles', null, 'Brussels', 'Bruxelles', 'BE', 50.8130, 4.3820, 'g', 'ulb.be'],
  ['B BRUSSEL01', 'Vrije Universiteit Brussel', null, 'Brussels', 'Bruxelles', 'BE', 50.8220, 4.3950, 't', 'vub.be'],
  // France
  ['F PARIS468', 'Sorbonne University', 'Sorbonne Université', 'Paris', 'Pariz', 'FR', 48.8470, 2.3570, 'g', 'sorbonne-universite.fr'],
  ['F PARIS001', 'Panthéon-Sorbonne University', 'Université Paris 1 Panthéon-Sorbonne', 'Paris', 'Pariz', 'FR', 48.8490, 2.3440, 'e', 'pantheonsorbonne.fr'],
  ['F LYON03', 'Jean Moulin University Lyon 3', 'Université Jean Moulin Lyon 3', 'Lyon', null, 'FR', 45.7500, 4.8560, 'g', 'univ-lyon3.fr'],
  ['F MARSEIL84', 'Aix-Marseille University', 'Aix-Marseille Université', 'Marseille', null, 'FR', 43.2950, 5.3770, 'g', 'univ-amu.fr'],
  ['F NICE42', 'Côte d\'Azur University', 'Université Côte d\'Azur', 'Nice', 'Nica', 'FR', 43.7000, 7.2700, 'a', 'univ-cotedazur.fr'],
  // Netherlands, UK, Ireland
  ['NL AMSTERD01', 'University of Amsterdam', 'Universiteit van Amsterdam', 'Amsterdam', null, 'NL', 52.3560, 4.9550, 'g', 'uva.nl'],
  ['NL DELFT01', 'Delft University of Technology', 'Technische Universiteit Delft', 'Delft', null, 'NL', 52.0020, 4.3730, 't', 'tudelft.nl'],
  ['NL GRONING01', 'University of Groningen', 'Rijksuniversiteit Groningen', 'Groningen', null, 'NL', 53.2190, 6.5630, 'g', 'rug.nl'],
  ['UK LONDON029', 'University College London', null, 'London', null, 'GB', 51.5246, -0.1340, 'g', 'ucl.ac.uk'],
  ['UK EDINBUR01', 'University of Edinburgh', null, 'Edinburgh', null, 'GB', 55.9445, -3.1892, 'g', 'ed.ac.uk'],
  ['UK MANCHES01', 'University of Manchester', null, 'Manchester', null, 'GB', 53.4668, -2.2339, 't', 'manchester.ac.uk'],
  ['IRL DUBLIN02', 'Trinity College Dublin', null, 'Dublin', null, 'IE', 53.3438, -6.2546, 'g', 'tcd.ie'],
  ['IRL GALWAY01', 'University of Galway', 'Ollscoil na Gaillimhe', 'Galway', null, 'IE', 53.2785, -9.0603, 'g', 'universityofgalway.ie'],
  // North & Baltic
  ['DK KOBENHA01', 'University of Copenhagen', 'Københavns Universitet', 'Copenhagen', 'Kopenhagen', 'DK', 55.6802, 12.5720, 'g', 'ku.dk'],
  ['DK ARHUS01', 'Aarhus University', 'Aarhus Universitet', 'Aarhus', null, 'DK', 56.1680, 10.2030, 'g', 'au.dk'],
  ['LT VILNIUS01', 'Vilnius University', 'Vilniaus universitetas', 'Vilnius', null, 'LT', 54.6828, 25.2870, 'g', 'vu.lt'],
  ['LT KAUNAS02', 'Kaunas University of Technology', 'Kauno technologijos universitetas', 'Kaunas', null, 'LT', 54.8990, 23.9120, 't', 'ktu.edu'],
  ['LV RIGA01', 'University of Latvia', 'Latvijas Universitāte', 'Riga', null, 'LV', 56.9510, 24.1160, 'g', 'lu.lv'],
  ['S STOCKHO01', 'Stockholm University', 'Stockholms universitet', 'Stockholm', null, 'SE', 59.3650, 18.0580, 'g', 'su.se'],
  ['S LUND01', 'Lund University', 'Lunds universitet', 'Lund', null, 'SE', 55.7116, 13.2036, 'g', 'lu.se'],
  ['S UPPSALA01', 'Uppsala University', 'Uppsala universitet', 'Uppsala', null, 'SE', 59.8500, 17.6300, 'm', 'uu.se'],
  ['EE TARTU02', 'University of Tartu', 'Tartu Ülikool', 'Tartu', null, 'EE', 58.3810, 26.7200, 'g', 'ut.ee'],
  ['N OSLO01', 'University of Oslo', 'Universitetet i Oslo', 'Oslo', null, 'NO', 59.9400, 10.7220, 'g', 'uio.no'],
  ['N TROMSO01', 'UiT The Arctic University of Norway', 'UiT Norges arktiske universitet', 'Tromsø', null, 'NO', 69.6810, 18.9770, 't', 'uit.no'],
  ['SF HELSINK01', 'University of Helsinki', 'Helsingin yliopisto', 'Helsinki', null, 'FI', 60.1720, 24.9500, 'g', 'helsinki.fi'],
  ['SF TAMPERE06', 'Tampere University', 'Tampereen yliopisto', 'Tampere', null, 'FI', 61.4940, 23.7790, 't', 'tuni.fi'],
  ['IS REYKJAV01', 'University of Iceland', 'Háskóli Íslands', 'Reykjavík', null, 'IS', 64.1400, -21.9500, 'g', 'hi.is'],
  // South-East & East
  ['BA MOSTAR01', 'University of Mostar', 'Sveučilište u Mostaru', 'Mostar', null, 'BA', 43.3440, 17.7960, 'g', 'sum.ba'],
  ['BA MOSTAR02', 'Džemal Bijedić University of Mostar', 'Univerzitet „Džemal Bijedić" u Mostaru', 'Mostar', null, 'BA', 43.3520, 17.8090, 't', 'unmo.ba'],
  ['BA SARAJEV01', 'University of Sarajevo', 'Univerzitet u Sarajevu', 'Sarajevo', null, 'BA', 43.8590, 18.4110, 'm', 'unsa.ba'],
  ['BA BANJA01', 'University of Banja Luka', 'Универзитет у Бањој Луци', 'Banja Luka', null, 'BA', 44.7720, 17.1920, 'g', 'unibl.org'],
  ['MNE PODGORI01', 'University of Montenegro', 'Univerzitet Crne Gore', 'Podgorica', null, 'ME', 42.4410, 19.2400, 'g', 'ucg.ac.me'],
  ['RS BEOGRAD02', 'University of Belgrade', 'Универзитет у Београду', 'Belgrade', 'Beograd', 'RS', 44.8180, 20.4570, 'g', 'bg.ac.rs'],
  ['RS NOVISAD02', 'University of Novi Sad', 'Универзитет у Новом Саду', 'Novi Sad', null, 'RS', 45.2460, 19.8510, 't', 'uns.ac.rs'],
  ['RS NIS01', 'University of Niš', 'Универзитет у Нишу', 'Niš', null, 'RS', 43.3200, 21.8960, 'g', 'ni.ac.rs'],
  ['AL TIRANA01', 'University of Tirana', 'Universiteti i Tiranës', 'Tirana', null, 'AL', 41.3170, 19.8150, 'g', 'unitir.edu.al'],
  ['MK SKOPJE01', 'Ss. Cyril and Methodius University in Skopje', 'Универзитет „Св. Кирил и Методиј" во Скопје', 'Skopje', null, 'MK', 41.9990, 21.4260, 'g', 'ukim.edu.mk'],
  ['BG SOFIA06', 'Sofia University St. Kliment Ohridski', 'Софийски университет „Св. Климент Охридски"', 'Sofia', 'Sofija', 'BG', 42.6930, 23.3350, 'g', 'uni-sofia.bg'],
  ['BG VARNA02', 'Technical University of Varna', 'Технически университет – Варна', 'Varna', null, 'BG', 43.2230, 27.9370, 't', 'tu-varna.bg'],
  ['RO BUCURES09', 'University of Bucharest', 'Universitatea din București', 'Bucharest', 'Bukurešt', 'RO', 44.4350, 26.1010, 'g', 'unibuc.ro'],
  ['RO CLUJNAP01', 'Babeș-Bolyai University', 'Universitatea Babeș-Bolyai', 'Cluj-Napoca', null, 'RO', 46.7670, 23.5910, 'g', 'ubbcluj.ro'],
  ['RO IASI02', 'Alexandru Ioan Cuza University of Iași', 'Universitatea „Alexandru Ioan Cuza" din Iași', 'Iași', null, 'RO', 47.1740, 27.5720, 'g', 'uaic.ro'],
  ['ua-knu', 'Taras Shevchenko National University of Kyiv', 'Київський національний університет імені Тараса Шевченка', 'Kyiv', 'Kijev', 'UA', 50.4420, 30.5110, 'g', 'knu.ua'],
  ['ua-lnu', 'Ivan Franko National University of Lviv', 'Львівський національний університет імені Івана Франка', 'Lviv', 'Lavov', 'UA', 49.8400, 24.0230, 'g', 'lnu.edu.ua'],
  ['TR ISTANBU04', 'Istanbul Technical University', 'İstanbul Teknik Üniversitesi', 'Istanbul', null, 'TR', 41.1050, 29.0250, 't', 'itu.edu.tr'],
  ['TR ISTANBU05', 'Boğaziçi University', 'Boğaziçi Üniversitesi', 'Istanbul', null, 'TR', 41.0840, 29.0510, 'e', 'bogazici.edu.tr'],
  ['TR ANKARA04', 'Middle East Technical University', 'Orta Doğu Teknik Üniversitesi', 'Ankara', null, 'TR', 39.8910, 32.7830, 't', 'metu.edu.tr'],
  ['ge-tsu', 'Ivane Javakhishvili Tbilisi State University', 'ივანე ჯავახიშვილის სახელობის თბილისის სახელმწიფო უნივერსიტეტი', 'Tbilisi', null, 'GE', 41.7100, 44.7780, 'g', 'tsu.ge'],
  // Rest of the world (partner countries: no Erasmus code, own slug)
  ['us-uiuc', 'University of Illinois Urbana-Champaign', null, 'Urbana-Champaign', null, 'US', 40.1020, -88.2272, 't', 'illinois.edu'],
  ['us-ucsd', 'University of California San Diego', null, 'San Diego', null, 'US', 32.8801, -117.2340, 'g', 'ucsd.edu'],
  ['ca-utoronto', 'University of Toronto', null, 'Toronto', null, 'CA', 43.6629, -79.3957, 'g', 'utoronto.ca'],
  ['jp-waseda', 'Waseda University', '早稲田大学', 'Tokyo', 'Tokio', 'JP', 35.7090, 139.7190, 'g', 'waseda.jp'],
  ['kr-korea', 'Korea University', '고려대학교', 'Seoul', 'Seul', 'KR', 37.5895, 127.0323, 'e', 'korea.ac.kr'],
  ['au-unimelb', 'University of Melbourne', null, 'Melbourne', null, 'AU', -37.7963, 144.9614, 'g', 'unimelb.edu.au'],
  ['ma-um5', 'Mohammed V University in Rabat', 'Université Mohammed V de Rabat', 'Rabat', null, 'MA', 34.0060, -6.8500, 'g', 'um5.ac.ma'],
  ['jo-ju', 'The University of Jordan', 'الجامعة الأردنية', 'Amman', 'Aman', 'JO', 32.0160, 35.8720, 'm', 'ju.edu.jo'],
];

const shortOf = (name) => {
  const caps = name.replace(/[–'"„]/g, ' ').split(/\s+/).filter((w) => /^[A-ZČŠŽÖÜ]/.test(w) && !['University', 'Universit', 'The'].includes(w));
  return caps.slice(0, 3).map((w) => w[0]).join('').toUpperCase() || name.slice(0, 4).toUpperCase();
};

const institutions = [
  { id: HOME, parentId: null, name: { hr: 'Sveučilište u Splitu', en: 'University of Split' }, short: 'UNIST', city: SPLIT, country: 'HR', lat: 43.5089, lon: 16.4689, url: 'https://www.unist.hr' },
  ...units.map((u) => ({ id: `HR SPLIT01-${u.id}`, parentId: HOME, name: { hr: u.hr, en: u.en }, short: u.short, city: SPLIT, country: 'HR', lat: u.lat, lon: u.lon })),
  ...P.map(([id, en, local, cityEn, cityHr, country, lat, lon, , host]) => ({
    id, parentId: null,
    name: local ? { en, local } : { en },
    short: shortOf(en),
    city: cityHr ? { hr: cityHr, en: cityEn } : { en: cityEn },
    country, lat, lon,
    url: `https://www.${host}`,
  })),
];
// Croatia is the home country; add it so every institution's country resolves.
countries.push(C('HR', 'Hrvatska', 'Croatia', 'srednja', true));

// ── Agreements ────────────────────────────────────────────────────────────
const partners = P.map(([id, , , , , country, , , type]) => ({ id, country, type, pop: 0.6 + rnd() * 1.4 }));
// Neighbours and big Erasmus countries get a popularity boost.
const BOOST = { BA: 1.6, SI: 1.5, IT: 1.4, ES: 1.2, PL: 1.2, AT: 1.3, DE: 1.1 };
partners.forEach((p) => { p.pop *= BOOST[p.country] ?? 1; });

const owners = [...units.map((u) => ({ id: `HR SPLIT01-${u.id}`, quota: u.quota, aff: u.aff, fields: u.fields, unit: u.id })),
  { id: HOME, quota: CENTRAL_QUOTA, aff: { g: 2, t: 1, e: 1, m: 1, a: 1 }, fields: CENTRAL_FIELDS, unit: 'central' }];
const affinity = (o, p) => (o.aff[p.type] ?? 0.25) * p.pop;
const pairs = new Set();
const assigned = new Map(owners.map((o) => [o.id, 0]));
const links = [];
function link(o, p) { pairs.add(`${o.id}|${p.id}`); assigned.set(o.id, assigned.get(o.id) + 1); links.push([o, p]); }

// Pass 1: every partner gets one agreement with the best-fitting unit that still has quota.
for (const p of sampleSome(partners, partners.length)) {
  const open = owners.filter((o) => assigned.get(o.id) < o.quota);
  link(weighted(open, (o) => affinity(o, p) * (o.quota - assigned.get(o.id))), p);
}
// Pass 2: fill every unit's remaining quota (no duplicate unit–partner pairs).
for (const o of owners) {
  while (assigned.get(o.id) < o.quota) {
    const free = partners.filter((p) => !pairs.has(`${o.id}|${p.id}`));
    if (!free.length) break;
    link(o, weighted(free, (p) => affinity(o, p)));
  }
}

const YEARS = ['2021/22', '2022/23', '2023/24', '2024/25'];
const agreements = links
  .sort((x, y) => (x[0].id + x[1].id).localeCompare(y[0].id + y[1].id))
  .map(([o, p], i) => {
    const fields = sampleSome(o.fields, rnd() < 0.7 ? 1 : 2).sort();
    const levelsPool = o.unit === 'oss' ? ['BA'] : o.unit === 'mefst' ? ['MA', 'PhD'] : ['BA', 'MA', 'PhD'];
    const levels = sampleSome(levelsPool, int(1, Math.min(2, levelsPool.length)));
    levels.sort((a, b) => ['BA', 'MA', 'PhD'].indexOf(a) - ['BA', 'MA', 'PhD'].indexOf(b));
    const types = ['study'];
    if (rnd() < 0.35) types.push('staff-teaching');
    if (rnd() < 0.15) types.push('traineeship');
    const from = pick(YEARS);
    return {
      id: `a-${String(i + 1).padStart(4, '0')}`,
      a: o.id, b: p.id,
      fields, levels, types,
      places: weighted([1, 2, 3, 4, 6], (n) => ({ 1: 3, 2: 5, 3: 2, 4: 1.5, 6: 0.5 })[n]),
      months: rnd() < 0.75 ? 5 : 10,
      validFrom: from,
      validTo: from === '2021/22' ? '2027/28' : '2028/29',
    };
  });

const usedCountries = new Set(institutions.map((i) => i.country));
const out = {
  meta: { version: 1, generated: '2026-11-26', source: 'mock', homeId: HOME, seed: SEED, note: 'Demo data: real universities and coordinates, invented agreements.' },
  regions,
  countries: countries.filter((c) => usedCountries.has(c.code)),
  institutions,
  agreements,
};
writeFileSync(new URL('../data/erasmus-mock.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');

// Summary
const cities = new Set(P.map((p) => `${p[3]}|${p[5]}`));
const perUnit = owners.map((o) => `${o.unit}:${assigned.get(o.id)}`).join(' ');
const perPartner = links.reduce((m, [, p]) => ((m[p.id] = (m[p.id] ?? 0) + 1), m), {});
console.log(`seed ${SEED}: ${P.length} partners, ${cities.size} cities, ${new Set(P.map((p) => p[5])).size} countries, ${agreements.length} agreements`);
console.log(`partners linked to >1 UNIST unit: ${Object.values(perPartner).filter((n) => n > 1).length} of ${P.length}`);
console.log(perUnit);
