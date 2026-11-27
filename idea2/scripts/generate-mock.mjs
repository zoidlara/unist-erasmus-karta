#!/usr/bin/env node
/**
 * Seeded, reproducible mock data generator for the Erasmus+ maps (idea 2 and idea 3).
 *
 *   node scripts/generate-mock.mjs            -> writes data/erasmus-mock.json
 *   node scripts/generate-mock.mjs --stdout   -> prints the JSON instead
 *
 * Output follows docs/data-model.md exactly (meta, regions, countries, institutions, agreements).
 * Partner universities, cities and coordinates are real (approximate campus coordinates);
 * Erasmus codes are best-effort and non-European partners use our own `x-..` slugs.
 * The AGREEMENTS are invented: same seed -> same file.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SEED = 20261126;
const TARGET_AGREEMENTS = 255;
const HOME = 'HR SPLIT01';

// ---------------------------------------------------------------- seeded RNG
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(SEED);
const randInt = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
function weightedPick(items, weightOf) {
  const total = items.reduce((s, it) => s + Math.max(0, weightOf(it)), 0);
  if (total <= 0) return null;
  let r = rnd() * total;
  for (const it of items) {
    r -= Math.max(0, weightOf(it));
    if (r <= 0) return it;
  }
  return items[items.length - 1];
}
function sample(arr, n) {
  const copy = [...arr];
  const out = [];
  while (out.length < n && copy.length) out.push(copy.splice(Math.floor(rnd() * copy.length), 1)[0]);
  return out;
}

// ---------------------------------------------------------------- regions (the 6 lines of the video)
const regions = [
  { id: 'mediteran', name: { hr: 'Mediteran', en: 'Mediterranean' }, color: '#0B5FAA', order: 1 },
  { id: 'srednja', name: { hr: 'Srednja Europa', en: 'Central Europe' }, color: '#4F86BF', order: 2 },
  { id: 'zapadna', name: { hr: 'Zapadna Europa', en: 'Western Europe' }, color: '#A9CBE6', order: 3 },
  { id: 'sjever', name: { hr: 'Sjever i Baltik', en: 'Nordics and Baltics' }, color: '#3FB27F', order: 4 },
  { id: 'jugoistok', name: { hr: 'Jugoistok i istok', en: 'South-East and East' }, color: '#C8B99A', order: 5 },
  { id: 'svijet', name: { hr: 'Ostatak svijeta', en: 'Rest of the world' }, color: '#F06FA8', order: 6 },
];

// code, hr, en, region, eu
const countryRows = [
  ['HR', 'Hrvatska', 'Croatia', 'jugoistok', true], // home country (no partners, needed for UNIST + units)
  ['IT', 'Italija', 'Italy', 'mediteran', true],
  ['MT', 'Malta', 'Malta', 'mediteran', true],
  ['GR', 'Grčka', 'Greece', 'mediteran', true],
  ['ES', 'Španjolska', 'Spain', 'mediteran', true],
  ['CY', 'Cipar', 'Cyprus', 'mediteran', true],
  ['PT', 'Portugal', 'Portugal', 'mediteran', true],
  ['SI', 'Slovenija', 'Slovenia', 'srednja', true],
  ['HU', 'Mađarska', 'Hungary', 'srednja', true],
  ['SK', 'Slovačka', 'Slovakia', 'srednja', true],
  ['AT', 'Austrija', 'Austria', 'srednja', true],
  ['CZ', 'Češka', 'Czechia', 'srednja', true],
  ['CH', 'Švicarska', 'Switzerland', 'srednja', false],
  ['PL', 'Poljska', 'Poland', 'srednja', true],
  ['DE', 'Njemačka', 'Germany', 'srednja', true],
  ['BE', 'Belgija', 'Belgium', 'zapadna', true],
  ['FR', 'Francuska', 'France', 'zapadna', true],
  ['NL', 'Nizozemska', 'Netherlands', 'zapadna', true],
  ['GB', 'Ujedinjeno Kraljevstvo', 'United Kingdom', 'zapadna', false],
  ['IE', 'Irska', 'Ireland', 'zapadna', true],
  ['DK', 'Danska', 'Denmark', 'sjever', true],
  ['LT', 'Litva', 'Lithuania', 'sjever', true],
  ['LV', 'Latvija', 'Latvia', 'sjever', true],
  ['SE', 'Švedska', 'Sweden', 'sjever', true],
  ['EE', 'Estonija', 'Estonia', 'sjever', true],
  ['NO', 'Norveška', 'Norway', 'sjever', false],
  ['FI', 'Finska', 'Finland', 'sjever', true],
  ['IS', 'Island', 'Iceland', 'sjever', false],
  ['BA', 'Bosna i Hercegovina', 'Bosnia and Herzegovina', 'jugoistok', false],
  ['ME', 'Crna Gora', 'Montenegro', 'jugoistok', false],
  ['RS', 'Srbija', 'Serbia', 'jugoistok', false],
  ['AL', 'Albanija', 'Albania', 'jugoistok', false],
  ['MK', 'Sjeverna Makedonija', 'North Macedonia', 'jugoistok', false],
  ['BG', 'Bugarska', 'Bulgaria', 'jugoistok', true],
  ['RO', 'Rumunjska', 'Romania', 'jugoistok', true],
  ['UA', 'Ukrajina', 'Ukraine', 'jugoistok', false],
  ['TR', 'Turska', 'Türkiye', 'jugoistok', false],
  ['GE', 'Gruzija', 'Georgia', 'jugoistok', false],
  ['JO', 'Jordan', 'Jordan', 'svijet', false],
  ['MA', 'Maroko', 'Morocco', 'svijet', false],
  ['US', 'SAD', 'United States', 'svijet', false],
  ['CA', 'Kanada', 'Canada', 'svijet', false],
  ['KR', 'Južna Koreja', 'South Korea', 'svijet', false],
  ['CN', 'Kina', 'China', 'svijet', false],
  ['JP', 'Japan', 'Japan', 'svijet', false],
  ['AU', 'Australija', 'Australia', 'svijet', false],
];
const countries = countryRows.map(([code, hr, en, region, eu]) => ({ code, name: { hr, en }, region, eu }));
const regionOf = Object.fromEntries(countries.map((c) => [c.code, c.region]));

// ---------------------------------------------------------------- UNIST and its units
// slug, hr, en, short, lat, lon, weight (≈ target agreements), fields (ISCED-F 2013), excluded regions
const unitRows = [
  ['efst', 'Ekonomski fakultet', 'Faculty of Economics, Business and Tourism', 'EFST', 43.5113, 16.4685, 40, ['0410', '0311', '1015', '0413'], []],
  ['fesb', 'Fakultet elektrotehnike, strojarstva i brodogradnje', 'Faculty of Electrical Engineering, Mechanical Engineering and Naval Architecture', 'FESB', 43.5115, 16.4691, 40, ['0714', '0715', '0716', '0613', '0612', '0713'], []],
  ['ffst', 'Filozofski fakultet', 'Faculty of Humanities and Social Sciences', 'FFST', 43.5094, 16.4652, 30, ['0232', '0222', '0223', '0313', '0314', '0113', '0231'], []],
  ['mefst', 'Medicinski fakultet', 'School of Medicine', 'MEFST', 43.5034, 16.4580, 22, ['0912', '0911', '0916'], []],
  ['pmfst', 'Prirodoslovno-matematički fakultet', 'Faculty of Science', 'PMFST', 43.5111, 16.4677, 20, ['0541', '0533', '0511', '0613'], []],
  ['fgag', 'Fakultet građevinarstva, arhitekture i geodezije', 'Faculty of Civil Engineering, Architecture and Geodesy', 'FGAG', 43.5108, 16.4683, 18, ['0732', '0731'], []],
  ['pravst', 'Pravni fakultet', 'Faculty of Law', 'PRAVST', 43.5113, 16.4699, 16, ['0421'], ['sjever', 'svijet']],
  ['ktf', 'Kemijsko-tehnološki fakultet', 'Faculty of Chemistry and Technology', 'KTF', 43.5112, 16.4672, 14, ['0711', '0531', '0721'], []],
  ['kifst', 'Kineziološki fakultet', 'Faculty of Kinesiology', 'KIFST', 43.5129, 16.4734, 12, ['1014'], []],
  ['umas', 'Umjetnička akademija', 'Arts Academy', 'UMAS', 43.5072, 16.4421, 12, ['0213', '0215', '0212'], []],
  ['pfst', 'Pomorski fakultet', 'Faculty of Maritime Studies', 'PFST', 43.5033, 16.4370, 10, ['1041', '0716'], []],
  ['kbf', 'Katolički bogoslovni fakultet', 'Catholic Faculty of Theology', 'KBF', 43.5069, 16.4363, 8, ['0221'], ['sjever', 'svijet', 'jugoistok']],
  ['ozs', 'Sveučilišni odjel zdravstvenih studija', 'University Department of Health Studies', 'OZS', 43.5040, 16.4588, 5, ['0913', '0915', '0914'], []],
  ['mora', 'Sveučilišni odjel za studije mora', 'University Department of Marine Studies', 'OSM', 43.5085, 16.4400, 4, ['0521', '0511', '0831'], []],
  ['oss', 'Sveučilišni odjel za stručne studije', 'University Department of Professional Studies', 'OSS', 43.5117, 16.4693, 4, ['0410', '0715', '0613'], []],
  ['forenzika', 'Sveučilišni odjel za forenzične znanosti', 'University Department of Forensic Sciences', 'OFZ', 43.5110, 16.4680, 2, ['0531', '1032'], []],
];
const SHARED_WEIGHT = 5; // agreements signed by UNIST as a whole ("Sveučilište (zajednički)")
const SHARED_FIELDS = ['0410', '0232', '0613', '0912', '0421', '0732'];

const unitId = (slug) => `unist-${slug}`;
const units = unitRows.map(([slug, hr, en, short, lat, lon, weight, fields, excluded]) => ({
  id: unitId(slug), slug, hr, en, short, lat, lon, weight, fields, excluded,
}));

const home = {
  id: HOME, parentId: null,
  name: { hr: 'Sveučilište u Splitu', en: 'University of Split' },
  short: 'UNIST', city: { hr: 'Split', en: 'Split' }, country: 'HR',
  lat: 43.5111, lon: 16.4690, url: 'https://www.unist.hr',
};

// ---------------------------------------------------------------- partner universities (real)
// country, id, name.en, name.local|null, short, city.en, city.hr|null, lat, lon, domain|null, size (1..3), preferred unit slugs
const P = [
  // Italy (25 — the "country with 25 universities" edge case)
  ['IT', 'I BOLOGNA01', 'University of Bologna', 'Alma Mater Studiorum – Università di Bologna', 'Bologna', 'Bologna', null, 44.4963, 11.3429, 'unibo.it', 3, []],
  ['IT', 'I ROMA01', 'Sapienza University of Rome', 'Sapienza Università di Roma', 'Sapienza', 'Rome', 'Rim', 41.9038, 12.5144, 'uniroma1.it', 3, []],
  ['IT', 'I ROMA02', 'University of Rome Tor Vergata', 'Università degli Studi di Roma "Tor Vergata"', 'Tor Vergata', 'Rome', 'Rim', 41.8537, 12.6047, 'uniroma2.it', 1, []],
  ['IT', 'I ROMA16', 'Roma Tre University', 'Università degli Studi Roma Tre', 'Roma Tre', 'Rome', 'Rim', 41.8566, 12.4797, 'uniroma3.it', 1, []],
  ['IT', 'I ROMA04', 'Pontifical Gregorian University', 'Pontificia Università Gregoriana', 'Gregoriana', 'Rome', 'Rim', 41.8996, 12.4847, null, 1, ['kbf']],
  ['IT', 'I ROMA05', 'University of Rome Foro Italico', 'Università degli Studi di Roma "Foro Italico"', 'Foro Italico', 'Rome', 'Rim', 41.9330, 12.4600, null, 1, ['kifst']],
  ['IT', 'I MILANO01', 'University of Milan', 'Università degli Studi di Milano', 'UniMi', 'Milan', 'Milano', 45.4600, 9.1946, 'unimi.it', 2, []],
  ['IT', 'I MILANO02', 'Politecnico di Milano', null, 'PoliMi', 'Milan', 'Milano', 45.4781, 9.2273, 'polimi.it', 3, ['fesb', 'fgag']],
  ['IT', 'I MILANO16', 'University of Milano-Bicocca', 'Università degli Studi di Milano-Bicocca', 'Bicocca', 'Milan', 'Milano', 45.5139, 9.2110, null, 1, []],
  ['IT', 'I MILANO04', 'Bocconi University', 'Università Commerciale Luigi Bocconi', 'Bocconi', 'Milan', 'Milano', 45.4504, 9.1890, 'unibocconi.it', 2, ['efst']],
  ['IT', 'I MILANO03', 'Catholic University of the Sacred Heart', 'Università Cattolica del Sacro Cuore', 'Cattolica', 'Milan', 'Milano', 45.4627, 9.1773, null, 1, ['kbf', 'efst']],
  ['IT', 'I PADOVA01', 'University of Padua', 'Università degli Studi di Padova', 'Padova', 'Padua', 'Padova', 45.4064, 11.8768, 'unipd.it', 3, []],
  ['IT', 'I TRIESTE01', 'University of Trieste', 'Università degli Studi di Trieste', 'Trieste', 'Trieste', 'Trst', 45.6587, 13.7934, null, 2, ['pfst']],
  ['IT', 'I VENEZIA01', "Ca' Foscari University of Venice", "Università Ca' Foscari Venezia", "Ca' Foscari", 'Venice', 'Venecija', 45.4343, 12.3266, null, 2, ['ffst', 'efst']],
  ['IT', 'I FIRENZE01', 'University of Florence', 'Università degli Studi di Firenze', 'Firenze', 'Florence', 'Firenca', 43.7777, 11.2594, null, 2, []],
  ['IT', 'I PISA01', 'University of Pisa', 'Università di Pisa', 'Pisa', 'Pisa', null, 43.7167, 10.3966, null, 1, []],
  ['IT', 'I TORINO01', 'University of Turin', 'Università degli Studi di Torino', 'Torino', 'Turin', 'Torino', 45.0697, 7.6889, null, 1, []],
  ['IT', 'I TORINO02', 'Politecnico di Torino', null, 'PoliTo', 'Turin', 'Torino', 45.0625, 7.6624, null, 2, ['fesb']],
  ['IT', 'I NAPOLI01', 'University of Naples Federico II', 'Università degli Studi di Napoli Federico II', 'Federico II', 'Naples', 'Napulj', 40.8450, 14.2577, null, 2, []],
  ['IT', 'I GENOVA01', 'University of Genoa', 'Università degli Studi di Genova', 'Genova', 'Genoa', 'Genova', 44.4144, 8.9264, null, 1, ['pfst']],
  ['IT', 'I BARI01', 'University of Bari Aldo Moro', 'Università degli Studi di Bari Aldo Moro', 'Bari', 'Bari', null, 41.1210, 16.8696, null, 1, []],
  ['IT', 'I PALERMO01', 'University of Palermo', 'Università degli Studi di Palermo', 'Palermo', 'Palermo', null, 38.1063, 13.3505, null, 1, []],
  ['IT', 'I CATANIA01', 'University of Catania', 'Università degli Studi di Catania', 'Catania', 'Catania', null, 37.5036, 15.0870, null, 1, []],
  ['IT', 'I ANCONA01', 'Marche Polytechnic University', 'Università Politecnica delle Marche', 'UnivPM', 'Ancona', 'Ankona', 43.5868, 13.5146, null, 1, ['mefst']],
  ['IT', 'I MACERAT01', 'University of Macerata', 'Università degli Studi di Macerata', 'Macerata', 'Macerata', null, 43.2985, 13.4534, null, 1, []],
  // Spain (12)
  ['ES', 'E MADRID03', 'Complutense University of Madrid', 'Universidad Complutense de Madrid', 'Complutense', 'Madrid', null, 40.4482, -3.7288, 'ucm.es', 3, []],
  ['ES', 'E MADRID04', 'Autonomous University of Madrid', 'Universidad Autónoma de Madrid', 'UAM', 'Madrid', null, 40.5440, -3.6963, 'uam.es', 2, []],
  ['ES', 'E MADRID14', 'Charles III University of Madrid', 'Universidad Carlos III de Madrid', 'UC3M', 'Madrid', null, 40.3326, -3.7650, 'uc3m.es', 1, ['pravst']],
  ['ES', 'E MADRID05', 'Technical University of Madrid', 'Universidad Politécnica de Madrid', 'UPM', 'Madrid', null, 40.4489, -3.7196, 'upm.es', 2, ['fesb', 'fgag']],
  ['ES', 'E BARCELO01', 'University of Barcelona', 'Universitat de Barcelona', 'UB', 'Barcelona', null, 41.3869, 2.1641, 'ub.edu', 3, []],
  ['ES', 'E BARCELO03', 'Polytechnic University of Catalonia', 'Universitat Politècnica de Catalunya', 'UPC', 'Barcelona', null, 41.3890, 2.1130, 'upc.edu', 2, ['fesb', 'pfst']],
  ['ES', 'E VALENCI01', 'University of Valencia', 'Universitat de València', 'València', 'Valencia', 'Valencija', 39.4780, -0.3640, 'uv.es', 2, []],
  ['ES', 'E VALENCI02', 'Polytechnic University of Valencia', 'Universitat Politècnica de València', 'UPV', 'Valencia', 'Valencija', 39.4815, -0.3406, null, 1, ['fgag']],
  ['ES', 'E SEVILLA01', 'University of Seville', 'Universidad de Sevilla', 'Sevilla', 'Seville', 'Sevilla', 37.3807, -5.9915, 'us.es', 2, []],
  ['ES', 'E GRANADA01', 'University of Granada', 'Universidad de Granada', 'Granada', 'Granada', null, 37.1847, -3.6010, 'ugr.es', 3, []],
  ['ES', 'E SALAMAN02', 'University of Salamanca', 'Universidad de Salamanca', 'Salamanca', 'Salamanca', null, 40.9617, -5.6672, 'usal.es', 1, ['ffst']],
  ['ES', 'E CADIZ01', 'University of Cádiz', 'Universidad de Cádiz', 'Cádiz', 'Cádiz', null, 36.5300, -6.2960, null, 1, ['pfst', 'mora']],
  // Poland (11)
  ['PL', 'PL WARSZAW01', 'University of Warsaw', 'Uniwersytet Warszawski', 'UW', 'Warsaw', 'Varšava', 52.2403, 21.0186, 'uw.edu.pl', 3, []],
  ['PL', 'PL WARSZAW02', 'Warsaw University of Technology', 'Politechnika Warszawska', 'PW', 'Warsaw', 'Varšava', 52.2206, 21.0100, 'pw.edu.pl', 2, ['fesb']],
  ['PL', 'PL KRAKOW01', 'Jagiellonian University', 'Uniwersytet Jagielloński', 'UJ', 'Kraków', 'Krakov', 50.0614, 19.9336, 'uj.edu.pl', 3, []],
  ['PL', 'PL KRAKOW02', 'AGH University of Krakow', 'Akademia Górniczo-Hutnicza im. Stanisława Staszica', 'AGH', 'Kraków', 'Krakov', 50.0647, 19.9234, 'agh.edu.pl', 2, ['fesb', 'ktf']],
  ['PL', 'PL GDANSK01', 'University of Gdańsk', 'Uniwersytet Gdański', 'UG', 'Gdańsk', 'Gdanjsk', 54.3956, 18.5733, null, 1, []],
  ['PL', 'PL GDYNIA02', 'Gdynia Maritime University', 'Uniwersytet Morski w Gdyni', 'UMG', 'Gdynia', null, 54.5205, 18.5385, null, 1, ['pfst']],
  ['PL', 'PL WROCLAW01', 'University of Wrocław', 'Uniwersytet Wrocławski', 'UWr', 'Wrocław', null, 51.1140, 17.0340, null, 1, []],
  ['PL', 'PL POZNAN01', 'Adam Mickiewicz University, Poznań', 'Uniwersytet im. Adama Mickiewicza w Poznaniu', 'UAM Poznań', 'Poznań', null, 52.4064, 16.9252, null, 2, []],
  ['PL', 'PL LODZ01', 'University of Łódź', 'Uniwersytet Łódzki', 'Łódź', 'Łódź', null, 51.7769, 19.4801, null, 1, []],
  ['PL', 'PL LUBLIN02', 'John Paul II Catholic University of Lublin', 'Katolicki Uniwersytet Lubelski Jana Pawła II', 'KUL', 'Lublin', null, 51.2465, 22.5420, null, 1, ['kbf']],
  ['PL', 'PL KATOWIC01', 'University of Silesia in Katowice', 'Uniwersytet Śląski w Katowicach', 'Śląski', 'Katowice', null, 50.2600, 19.0250, null, 1, []],
  // Germany (7) — includes the very long name edge case
  ['DE', 'D BONN01', 'Rheinische Friedrich-Wilhelms-Universität Bonn', 'Rheinische Friedrich-Wilhelms-Universität Bonn', 'Bonn', 'Bonn', null, 50.7339, 7.1022, 'uni-bonn.de', 2, []],
  ['DE', 'D MUNCHEN01', 'LMU Munich', 'Ludwig-Maximilians-Universität München', 'LMU', 'Munich', 'München', 48.1508, 11.5805, 'lmu.de', 2, []],
  ['DE', 'D MUNCHEN02', 'Technical University of Munich', 'Technische Universität München', 'TUM', 'Munich', 'München', 48.1497, 11.5679, 'tum.de', 2, ['fesb']],
  ['DE', 'D BERLIN13', 'Humboldt University of Berlin', 'Humboldt-Universität zu Berlin', 'HU Berlin', 'Berlin', null, 52.5180, 13.3934, 'hu-berlin.de', 2, []],
  ['DE', 'D HAMBURG01', 'University of Hamburg', 'Universität Hamburg', 'Hamburg', 'Hamburg', null, 53.5670, 9.9840, 'uni-hamburg.de', 1, []],
  ['DE', 'D EICHSTA01', 'Catholic University of Eichstätt-Ingolstadt', 'Katholische Universität Eichstätt-Ingolstadt', 'KU Eichstätt', 'Eichstätt', null, 48.8890, 11.1900, null, 1, ['kbf']],
  ['DE', 'D KOLN03', 'German Sport University Cologne', 'Deutsche Sporthochschule Köln', 'DSHS Köln', 'Cologne', 'Köln', 50.9380, 6.8920, null, 1, ['kifst']],
  // Portugal (4) — Lisbon has 3
  ['PT', 'P LISBOA109', 'University of Lisbon', 'Universidade de Lisboa', 'ULisboa', 'Lisbon', 'Lisabon', 38.7527, -9.1580, 'ulisboa.pt', 2, []],
  ['PT', 'P LISBOA03', 'NOVA University Lisbon', 'Universidade NOVA de Lisboa', 'NOVA', 'Lisbon', 'Lisabon', 38.7330, -9.1600, null, 1, []],
  ['PT', 'P LISBOA07', 'ISCTE – University Institute of Lisbon', 'ISCTE – Instituto Universitário de Lisboa', 'ISCTE', 'Lisbon', 'Lisabon', 38.7480, -9.1530, null, 1, ['efst']],
  ['PT', 'P PORTO02', 'University of Porto', 'Universidade do Porto', 'U.Porto', 'Porto', null, 41.1475, -8.6110, 'up.pt', 2, []],
  // Greece (4) — non-Latin local names
  ['GR', 'G ATHINE01', 'National and Kapodistrian University of Athens', 'Εθνικό και Καποδιστριακό Πανεπιστήμιο Αθηνών', 'EKPA', 'Athens', 'Atena', 37.9680, 23.7790, 'uoa.gr', 2, []],
  ['GR', 'G THESSAL01', 'Aristotle University of Thessaloniki', 'Αριστοτέλειο Πανεπιστήμιο Θεσσαλονίκης', 'AUTh', 'Thessaloniki', 'Solun', 40.6301, 22.9563, 'auth.gr', 2, []],
  ['GR', 'G PATRA01', 'University of Patras', 'Πανεπιστήμιο Πατρών', 'Patras', 'Patras', null, 38.2900, 21.7880, null, 1, []],
  ['GR', 'G KRITIS09', 'University of Crete', 'Πανεπιστήμιο Κρήτης', 'Crete', 'Heraklion', null, 35.3080, 25.0800, null, 1, ['mefst', 'mora']],
  // France (4)
  ['FR', 'F PARIS468', 'Sorbonne University', 'Sorbonne Université', 'Sorbonne', 'Paris', 'Pariz', 48.8470, 2.3570, 'sorbonne-universite.fr', 2, []],
  ['FR', 'F LYON03', 'Jean Moulin University Lyon 3', 'Université Jean Moulin Lyon 3', 'Lyon 3', 'Lyon', null, 45.7500, 4.8530, null, 1, ['pravst', 'efst']],
  ['FR', 'F MARSEIL84', 'Aix-Marseille University', 'Aix-Marseille Université', 'AMU', 'Marseille', null, 43.2950, 5.3810, null, 1, []],
  ['FR', 'F TOULOUS01', 'Toulouse Capitole University', 'Université Toulouse Capitole', 'Toulouse', 'Toulouse', null, 43.6066, 1.4377, null, 1, ['pravst']],
  // Austria, Slovenia, Czechia, Hungary, Slovakia, Switzerland
  ['AT', 'A WIEN01', 'University of Vienna', 'Universität Wien', 'Uni Wien', 'Vienna', 'Beč', 48.2131, 16.3600, 'univie.ac.at', 2, []],
  ['AT', 'A GRAZ01', 'University of Graz', 'Universität Graz', 'Uni Graz', 'Graz', null, 47.0777, 15.4497, 'uni-graz.at', 2, []],
  ['AT', 'A INNSBRU01', 'University of Innsbruck', 'Universität Innsbruck', 'Innsbruck', 'Innsbruck', null, 47.2627, 11.3845, null, 1, ['kifst']],
  ['SI', 'SI LJUBLJA01', 'University of Ljubljana', 'Univerza v Ljubljani', 'UL', 'Ljubljana', null, 46.0490, 14.5040, 'uni-lj.si', 3, []],
  ['SI', 'SI MARIBOR01', 'University of Maribor', 'Univerza v Mariboru', 'UM', 'Maribor', null, 46.5590, 15.6380, 'um.si', 2, []],
  ['SI', 'SI KOPER03', 'University of Primorska', 'Univerza na Primorskem', 'UP', 'Koper', null, 45.5460, 13.7300, null, 1, ['mora']],
  ['CZ', 'CZ PRAHA07', 'Charles University', 'Univerzita Karlova', 'UK Praha', 'Prague', 'Prag', 50.0880, 14.4030, 'cuni.cz', 2, []],
  ['CZ', 'CZ BRNO05', 'Masaryk University', 'Masarykova univerzita', 'MUNI', 'Brno', null, 49.1990, 16.6050, 'muni.cz', 2, []],
  ['CZ', 'CZ PRAHA10', 'Czech Technical University in Prague', 'České vysoké učení technické v Praze', 'ČVUT', 'Prague', 'Prag', 50.1030, 14.3910, 'cvut.cz', 1, ['fesb', 'fgag']],
  ['HU', 'HU BUDAPES01', 'Eötvös Loránd University', 'Eötvös Loránd Tudományegyetem', 'ELTE', 'Budapest', 'Budimpešta', 47.4900, 19.0590, 'elte.hu', 2, []],
  ['HU', 'HU PECS01', 'University of Pécs', 'Pécsi Tudományegyetem', 'PTE', 'Pécs', 'Pečuh', 46.0760, 18.2280, null, 1, []],
  ['SK', 'SK BRATISL02', 'Comenius University Bratislava', 'Univerzita Komenského v Bratislave', 'UK Bratislava', 'Bratislava', null, 48.1430, 17.1150, 'uniba.sk', 1, []],
  ['SK', 'SK KOSICE03', 'Technical University of Košice', 'Technická univerzita v Košiciach', 'TUKE', 'Košice', null, 48.7300, 21.2450, null, 1, ['fesb']],
  ['CH', 'CH ZURICH01', 'University of Zurich', 'Universität Zürich', 'UZH', 'Zurich', 'Zürich', 47.3740, 8.5510, 'uzh.ch', 1, []],
  // Western Europe
  ['BE', 'B LEUVEN01', 'KU Leuven', 'Katholieke Universiteit Leuven', 'KU Leuven', 'Leuven', null, 50.8780, 4.7000, 'kuleuven.be', 2, ['kbf']],
  ['BE', 'B GENT01', 'Ghent University', 'Universiteit Gent', 'UGent', 'Ghent', 'Gent', 51.0460, 3.7250, 'ugent.be', 2, []],
  ['NL', 'NL AMSTERD01', 'University of Amsterdam', 'Universiteit van Amsterdam', 'UvA', 'Amsterdam', null, 52.3560, 4.9550, 'uva.nl', 2, []],
  ['NL', 'NL DELFT01', 'Delft University of Technology', 'Technische Universiteit Delft', 'TU Delft', 'Delft', null, 51.9990, 4.3730, 'tudelft.nl', 2, ['fesb', 'pfst', 'fgag']],
  ['GB', 'UK EDINBUR01', 'University of Edinburgh', null, 'Edinburgh', 'Edinburgh', null, 55.9445, -3.1892, 'ed.ac.uk', 1, []],
  ['GB', 'UK PLYMOUT01', 'University of Plymouth', null, 'Plymouth', 'Plymouth', null, 50.3755, -4.1393, null, 1, ['pfst', 'mora']],
  ['IE', 'IRL DUBLIN01', 'Trinity College Dublin', null, 'TCD', 'Dublin', null, 53.3438, -6.2546, 'tcd.ie', 1, []],
  ['MT', 'MT MALTA01', 'University of Malta', "L-Università ta' Malta", 'UM Malta', 'Msida', null, 35.9020, 14.4840, 'um.edu.mt', 1, []],
  ['CY', 'CY NICOSIA01', 'University of Cyprus', 'Πανεπιστήμιο Κύπρου', 'UCY', 'Nicosia', 'Nikozija', 35.1450, 33.4120, 'ucy.ac.cy', 1, []],
  // Nordics and Baltics
  ['DK', 'DK KOBENHA01', 'University of Copenhagen', 'Københavns Universitet', 'KU', 'Copenhagen', 'Kopenhagen', 55.6800, 12.5720, 'ku.dk', 1, []],
  ['SE', 'S LUND01', 'Lund University', 'Lunds universitet', 'Lund', 'Lund', null, 55.7119, 13.2030, 'lu.se', 1, []],
  ['SE', 'S GOTEBOR01', 'University of Gothenburg', 'Göteborgs universitet', 'GU', 'Gothenburg', 'Göteborg', 57.6980, 11.9710, 'gu.se', 1, []],
  ['FI', 'SF HELSINK01', 'University of Helsinki', 'Helsingin yliopisto', 'Helsinki', 'Helsinki', null, 60.1720, 24.9500, 'helsinki.fi', 2, []],
  ['FI', 'SF TURKU01', 'University of Turku', 'Turun yliopisto', 'Turku', 'Turku', null, 60.4550, 22.2850, null, 1, []],
  ['NO', 'N BERGEN01', 'University of Bergen', 'Universitetet i Bergen', 'UiB', 'Bergen', null, 60.3880, 5.3230, 'uib.no', 1, ['mora']],
  ['IS', 'IS REYKJAV01', 'University of Iceland', 'Háskóli Íslands', 'HÍ', 'Reykjavík', null, 64.1400, -21.9500, 'hi.is', 1, []],
  ['LT', 'LT VILNIUS01', 'Vilnius University', 'Vilniaus universitetas', 'VU', 'Vilnius', null, 54.6830, 25.2870, 'vu.lt', 1, []],
  ['LT', 'LT KLAIPED01', 'Klaipėda University', 'Klaipėdos universitetas', 'KU Klaipėda', 'Klaipėda', null, 55.7110, 21.1390, null, 1, ['pfst']],
  ['LV', 'LV RIGA01', 'University of Latvia', 'Latvijas Universitāte', 'LU', 'Riga', null, 56.9510, 24.1160, 'lu.lv', 1, []],
  ['EE', 'EE TARTU02', 'University of Tartu', 'Tartu Ülikool', 'Tartu', 'Tartu', null, 58.3810, 26.7200, 'ut.ee', 1, []],
  // South-East and East
  ['BA', 'BIH SARAJEV01', 'University of Sarajevo', 'Univerzitet u Sarajevu', 'UNSA', 'Sarajevo', null, 43.8590, 18.4120, 'unsa.ba', 3, []],
  ['BA', 'BIH MOSTAR01', 'University of Mostar', 'Sveučilište u Mostaru', 'SUM', 'Mostar', null, 43.3470, 17.7960, 'sum.ba', 3, []],
  ['BA', 'BIH BANJA01', 'University of Banja Luka', 'Универзитет у Бањој Луци', 'UNIBL', 'Banja Luka', null, 44.7720, 17.1910, null, 1, []],
  ['RS', 'RS BEOGRAD02', 'University of Belgrade', 'Универзитет у Београду', 'UB Beograd', 'Belgrade', 'Beograd', 44.8190, 20.4580, 'bg.ac.rs', 2, []],
  ['RS', 'RS NOVISAD02', 'University of Novi Sad', 'Универзитет у Новом Саду', 'UNS', 'Novi Sad', null, 45.2460, 19.8510, 'uns.ac.rs', 1, []],
  ['ME', 'ME PODGORI01', 'University of Montenegro', 'Univerzitet Crne Gore', 'UCG', 'Podgorica', null, 42.4410, 19.2470, 'ucg.ac.me', 1, []],
  ['MK', 'MK SKOPJE01', 'Ss. Cyril and Methodius University in Skopje', 'Универзитет „Св. Кирил и Методиј“ во Скопје', 'UKIM', 'Skopje', null, 41.9990, 21.4340, 'ukim.edu.mk', 1, []],
  ['AL', 'AL TIRANA01', 'University of Tirana', 'Universiteti i Tiranës', 'UT', 'Tirana', null, 41.3170, 19.8240, null, 1, []],
  ['BG', 'BG SOFIA06', 'Sofia University "St. Kliment Ohridski"', 'Софийски университет „Св. Климент Охридски“', 'SU Sofija', 'Sofia', 'Sofija', 42.6930, 23.3350, 'uni-sofia.bg', 1, []],
  ['BG', 'BG VARNA03', 'Nikola Vaptsarov Naval Academy', 'Висше военноморско училище „Никола Йонков Вапцаров“', 'NVNA', 'Varna', null, 43.2050, 27.9170, null, 1, ['pfst']],
  ['RO', 'RO BUCURES09', 'University of Bucharest', 'Universitatea din București', 'UniBuc', 'Bucharest', 'Bukurešt', 44.4350, 26.1010, 'unibuc.ro', 1, []],
  ['RO', 'RO CLUJNAP01', 'Babeș-Bolyai University', 'Universitatea Babeș-Bolyai', 'UBB', 'Cluj-Napoca', null, 46.7670, 23.5910, 'ubbcluj.ro', 1, []],
  ['UA', 'UA KYIV01', 'Taras Shevchenko National University of Kyiv', 'Київський національний університет імені Тараса Шевченка', 'KNU', 'Kyiv', 'Kijev', 50.4420, 30.5110, 'knu.ua', 1, []],
  ['TR', 'TR ISTANBU03', 'Istanbul University', 'İstanbul Üniversitesi', 'İÜ', 'Istanbul', null, 41.0130, 28.9640, 'istanbul.edu.tr', 2, []],
  ['TR', 'TR ANKARA04', 'Middle East Technical University', 'Orta Doğu Teknik Üniversitesi', 'ODTÜ', 'Ankara', null, 39.8910, 32.7830, 'metu.edu.tr', 1, ['fesb']],
  ['TR', 'TR IZMIR02', 'Ege University', 'Ege Üniversitesi', 'Ege', 'İzmir', null, 38.4560, 27.2260, 'ege.edu.tr', 1, []],
  ['GE', 'GE TBILISI01', 'Ivane Javakhishvili Tbilisi State University', 'ივანე ჯავახიშვილის სახელობის თბილისის სახელმწიფო უნივერსიტეტი', 'TSU', 'Tbilisi', null, 41.7100, 44.7780, 'tsu.ge', 1, []],
  // Rest of the world (no Erasmus codes: own slugs)
  ['US', 'x-us-uiuc', 'University of Illinois Urbana-Champaign', null, 'UIUC', 'Urbana-Champaign', null, 40.1020, -88.2272, 'illinois.edu', 1, []],
  ['US', 'x-us-fsu', 'Florida State University', null, 'FSU', 'Tallahassee', null, 30.4419, -84.2985, 'fsu.edu', 1, ['kifst']],
  ['CA', 'x-ca-ubc', 'University of British Columbia', null, 'UBC', 'Vancouver', null, 49.2606, -123.2460, 'ubc.ca', 1, []],
  ['JP', 'x-jp-kyoto', 'Kyoto University', '京都大学', 'Kyoto', 'Kyoto', null, 35.0262, 135.7808, 'kyoto-u.ac.jp', 1, []],
  ['KR', 'x-kr-snu', 'Seoul National University', '서울대학교', 'SNU', 'Seoul', 'Seul', 37.4600, 126.9520, 'snu.ac.kr', 1, []],
  ['CN', 'x-cn-tongji', 'Tongji University', '同济大学', 'Tongji', 'Shanghai', 'Šangaj', 31.2840, 121.4980, 'tongji.edu.cn', 1, ['fgag']],
  ['AU', 'x-au-uq', 'University of Queensland', null, 'UQ', 'Brisbane', null, -27.4975, 153.0137, 'uq.edu.au', 1, ['mora']],
  ['MA', 'x-ma-uh2c', 'Hassan II University of Casablanca', 'جامعة الحسن الثاني بالدار البيضاء', 'UH2C', 'Casablanca', null, 33.5730, -7.5890, null, 1, []],
  ['JO', 'x-jo-ju', 'University of Jordan', 'الجامعة الأردنية', 'JU', 'Amman', 'Aman', 32.0130, 35.8720, 'ju.edu.jo', 1, []],
];

const partners = P.map(([country, id, en, local, short, cityEn, cityHr, lat, lon, domain, size, pref]) => {
  const inst = {
    id, parentId: null,
    name: local && local !== en ? { en, local } : { en },
    short,
    city: cityHr ? { hr: cityHr, en: cityEn } : { en: cityEn },
    country, lat, lon,
  };
  if (domain) inst.url = `https://www.${domain}`;
  return { inst, size, pref, region: regionOf[country] };
});

// ---------------------------------------------------------------- agreements
const pairKey = (a, b) => `${a}|${b}`;
const pairs = new Set();
const assigned = Object.fromEntries(units.map((u) => [u.id, 0]));
const raw = []; // {a, b}

const allowed = (u, p) => !u.excluded.includes(p.region) && !pairs.has(pairKey(u.id, p.inst.id));
function add(aId, p) {
  pairs.add(pairKey(aId, p.inst.id));
  raw.push({ a: aId, b: p.inst.id });
  if (aId in assigned) assigned[aId]++;
}

// 1) every partner gets one agreement (preferred units first)
for (const p of partners) {
  const prefUnits = units.filter((u) => p.pref.includes(u.slug) && allowed(u, p));
  const pool = prefUnits.length ? prefUnits : units.filter((u) => allowed(u, p));
  const u = weightedPick(pool, (x) => x.weight - assigned[x.id] + 1);
  add(u.id, p);
}

// 2) agreements signed by UNIST as a whole
for (const p of sample(partners.filter((p) => p.size >= 2), SHARED_WEIGHT)) add(HOME, p);

// 3) fill each unit up to its weight; big/prefered partners attract more (→ interchange stations)
let guard = 0;
while (raw.length < TARGET_AGREEMENTS && guard++ < 10000) {
  const u = weightedPick(units, (x) => x.weight - assigned[x.id]);
  if (!u) break;
  const pool = partners.filter((p) => allowed(u, p));
  if (!pool.length) { assigned[u.id] = u.weight; continue; }
  const p = weightedPick(pool, (x) => x.size * x.size + (x.pref.includes(u.slug) ? 6 : 0));
  add(u.id, p);
}

const LEVEL_SETS = [['BA'], ['MA'], ['BA', 'MA'], ['BA', 'MA'], ['BA', 'MA'], ['MA', 'PhD'], ['BA', 'MA', 'PhD']];
const unitById = Object.fromEntries(units.map((u) => [u.id, u]));
const orderIndex = Object.fromEntries([[HOME, -1], ...units.map((u, i) => [u.id, i])]);
const partnerIndex = Object.fromEntries(partners.map((p, i) => [p.inst.id, i]));

raw.sort((x, y) => orderIndex[x.a] - orderIndex[y.a] || partnerIndex[x.b] - partnerIndex[y.b]);

const agreements = raw.map((r, i) => {
  const u = unitById[r.a];
  const fieldPool = u ? u.fields : SHARED_FIELDS;
  const fields = sample(fieldPool, Math.min(fieldPool.length, randInt(1, 3))).sort();
  let levels = pick(LEVEL_SETS);
  if (u?.slug === 'mefst') levels = rnd() < 0.7 ? ['MA'] : ['MA', 'PhD']; // integrated studies
  const types = ['study'];
  if (rnd() < 0.15) types.push('traineeship');
  if (rnd() < 0.35) types.push('staff-teaching');
  if (rnd() < 0.2) types.push('staff-training');
  const from = pick(['2021/22', '2022/23', '2023/24']);
  const to = pick(['2027/28', '2027/28', '2028/29', '2029/30']);
  return {
    id: `a-${String(i + 1).padStart(4, '0')}`,
    a: r.a, b: r.b, fields, levels, types,
    places: weightedPick([1, 2, 3, 4, 6], (n) => ({ 1: 3, 2: 5, 3: 3, 4: 2, 6: 1 })[n]),
    months: pick([5, 5, 5, 6, 10]),
    validFrom: from, validTo: to,
  };
});

// ---------------------------------------------------------------- mobilities per year (idea2 "godine" page)
// Optional field from docs/data-model.md ("Optional later: mobilities"): people who actually went, per calendar year.
// Uses its own RNG stream so everything above stays byte-identical to earlier versions of the file.
const rndM = mulberry32(SEED + 1);
const YEARS = [2021, 2022, 2023, 2024];
const TREND = { 2021: 0.45, 2022: 0.8, 2023: 1.0, 2024: 1.2 }; // post-pandemic recovery
function poisson(lambda) {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rndM();
  } while (p > L);
  return k - 1;
}
for (const ag of agreements) {
  const start = Number(ag.validFrom.slice(0, 4));
  const staff = ag.types.some((t) => t.startsWith('staff')) ? 0.4 : 0;
  const m = {};
  for (const y of YEARS) {
    if (y < start) continue;
    const n = poisson(((ag.places ?? 1) * 0.55 + staff) * TREND[y]);
    if (n > 0) m[String(y)] = n;
  }
  if (Object.keys(m).length) ag.mobilities = m;
}

// ---------------------------------------------------------------- assemble
const institutions = [
  home,
  ...units.map((u) => ({
    id: u.id, parentId: HOME, name: { hr: u.hr, en: u.en }, short: u.short,
    city: { hr: 'Split', en: 'Split' }, country: 'HR', lat: u.lat, lon: u.lon,
  })),
  ...partners.map((p) => p.inst),
];

const data = {
  meta: { version: 1, generated: '2026-11-26', source: 'mock', homeId: HOME },
  regions,
  countries,
  institutions,
  agreements,
};

// ---------------------------------------------------------------- sanity report (stderr)
const usedCountries = new Set(partners.map((p) => p.inst.country));
const perPartner = {};
for (const a of agreements) perPartner[a.b] = (perPartner[a.b] || 0) + 1;
const perUnit = {};
for (const a of agreements) perUnit[a.a] = (perUnit[a.a] || 0) + 1;
const interchange = Object.values(perPartner).filter((n) => n >= 2).length;
const single = Object.values(perPartner).filter((n) => n === 1).length;
console.error(
  `partners ${partners.length} in ${usedCountries.size} countries · agreements ${agreements.length} · ` +
    `partners with 1 agreement ${single} · with 2+ ${interchange}`,
);
const perYear = Object.fromEntries(YEARS.map((y) => [y, agreements.reduce((sum, a) => sum + (a.mobilities?.[y] ?? 0), 0)]));
console.error('mobilities per year:', JSON.stringify(perYear));
console.error('per unit:', Object.entries(perUnit).map(([k, v]) => `${k.replace('unist-', '')} ${v}`).join(', '));

const json = JSON.stringify(data, null, 1);
if (process.argv.includes('--stdout')) {
  process.stdout.write(json);
} else {
  const out = resolve(dirname(fileURLToPath(import.meta.url)), '../data/erasmus-mock.json');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, json + '\n');
  console.error(`wrote ${out} (${(json.length / 1024).toFixed(0)} KB)`);
}
