// Builds idea3/data/world.topo.json from Natural Earth (world-atlas npm package).
// Europe + margin keeps the 1:50m detail (Croatian coast and islands), the rest
// of the world uses 1:110m, so the file stays small enough for the budget.
// Run: npm run geo
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';
import { topology } from 'topojson-server';

const require = createRequire(import.meta.url);
const read = (f) => JSON.parse(readFileSync(require.resolve(`world-atlas/${f}`), 'utf8'));

const t50 = read('countries-50m.json');
const t110 = read('countries-110m.json');
const f50 = feature(t50, t50.objects.countries).features;
const f110 = feature(t110, t110.objects.countries).features;
const key = (f) => f.id ?? f.properties.name;
const by110 = new Map(f110.map((f) => [key(f), f]));

// Detail box: Europe, North Africa coast, Turkey, Caucasus.
const BOX = { w: -32, e: 52, s: 26, n: 72 };
function bbox(geom) {
  let w = Infinity, e = -Infinity, s = Infinity, n = -Infinity;
  const walk = (c) => {
    if (typeof c[0] === 'number') {
      w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1]);
    } else c.forEach(walk);
  };
  walk(geom.coordinates);
  return { w, e, s, n };
}
const intersects = (b) => !(b.e < BOX.w || b.w > BOX.e || b.n < BOX.s || b.s > BOX.n);

const round = (c) => (typeof c[0] === 'number' ? [Math.round(c[0] * 1000) / 1000, Math.round(c[1] * 1000) / 1000] : c.map(round));

let detailed = 0;
const out = [];
for (const f of f50) {
  if (!f.geometry) continue;
  const inBox = intersects(bbox(f.geometry));
  // Russia straddles everything: keep 50m (it borders the Baltics/Finland).
  const src = inBox ? f : by110.get(key(f)) ?? null;
  if (!src || !src.geometry) continue; // tiny islands missing at 110m outside Europe
  if (inBox) detailed++;
  out.push({ type: 'Feature', id: f.id ?? null, properties: { name: f.properties.name }, geometry: { type: src.geometry.type, coordinates: round(src.geometry.coordinates) } });
}

const topo = topology({ countries: { type: 'FeatureCollection', features: out } }, 1e5);
const json = JSON.stringify(topo);
writeFileSync(new URL('../data/world.topo.json', import.meta.url), json);
console.log(`countries: ${out.length} (${detailed} at 1:50m), ${(json.length / 1024).toFixed(0)} KB`);
