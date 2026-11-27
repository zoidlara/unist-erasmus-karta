// Route geometry for the map: either one arc per destination ("direct") or a
// flow tree ("bundle"): Split → corridors (destinations in a similar direction)
// → country trunks → branches that split off at the end to each city.
// Every edge is drawn as parallel strands, one per region, like idea 2's
// bundled subway tracks; at a junction each strand peels off into its branch.
// Geometry is in base projected coordinates; widths and offsets in screen px.
import type { GeoProjection } from 'd3-geo';
import type { City } from './data';
import { inkFor } from './data';
import { arcPoints, type Pt } from './geo';

export interface RouteRow { c: City; n: number }
export interface Strand {
  region: string;
  color: string;
  n: number;
  w: number; // stroke width, px
  o0: number; // offset from the centre line at the start of the edge, px
  o1: number; // … and at the end
  leaves: Set<string>;
}
export interface Edge {
  id: string;
  pts: Pt[];
  nrm: Pt[]; // unit normals of pts (same in screen space: the zoom is uniform)
  strands: Strand[];
  /**
   * trunk: ends at a junction (fan = all its children are final branches);
   * branch: the last piece from a junction into a city;
   * direct: a single route straight from Split.
   */
  kind: 'trunk' | 'branch' | 'direct';
  fan?: boolean;
  n: number; // agreements carried by this edge
  width: number; // screen px
  color: string;
  leaves: Set<string>; // destination city keys reached through this edge
  depth: number; // 0 = leaves Split
  delay: number; // intro timing (ms)
  dur: number;
}

const W_MIN = 1.3, W_MAX = 9;
/** Width of one region's strand inside a trunk or corridor. */
const strandWidth = (n: number) => Math.max(1.5, Math.min(6, 0.8 + 0.75 * Math.sqrt(n)));
const GAP = 1.2; // px between strands; the casing shows through as a light seam
/** Final branches into a city stay thin so the trunks carry the hierarchy. */
const leafWidth = (n: number) => Math.min(2.6, 1.3 + 0.3 * (n - 1));
export const widthFor = (n: number) => Math.max(W_MIN, Math.min(W_MAX, 0.9 + 1.05 * Math.sqrt(n)));

type V = [number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k];
const len = (a: V) => Math.hypot(a[0], a[1]);
const norm = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const rot = (a: V, r: number): V => [a[0] * Math.cos(r) - a[1] * Math.sin(r), a[0] * Math.sin(r) + a[1] * Math.cos(r)];
const angle = (a: V) => Math.atan2(a[1], a[0]);
const angDiff = (a: number, b: number) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

function normals(pts: Pt[]): Pt[] {
  return pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const d = norm([b[0] - a[0], b[1] - a[1]]);
    return [-d[1], d[0]];
  });
}

/** Cubic Bézier sampled to a polyline. */
function bezier(p0: V, p1: V, p2: V, p3: V, steps = 22): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return out;
}

/**
 * Every curve leaving Split turns the same way (a consistent "swirl"), so two
 * routes in neighbouring directions bend in parallel instead of crossing.
 */
const SWIRL = -0.34; // radians, applied to the start tangent at Split

export function directEdges(rows: RouteRow[], proj: GeoProjection, home: [number, number], rank: (k: string) => number): Edge[] {
  return rows.map((r) => {
    const rk = rank(r.c.key);
    const pts = arcPoints(proj, home, [r.c.lon, r.c.lat]);
    const color = inkFor(r.c.region.color);
    const width = widthFor(r.n) * 0.75;
    return {
      id: `d:${r.c.key}`, pts, nrm: normals(pts), kind: 'direct' as const,
      strands: [{ region: r.c.region.id, color, n: r.n, w: width, o0: 0, o1: 0, leaves: new Set([r.c.key]) }],
      n: r.n, width, color,
      leaves: new Set([r.c.key]), depth: 0, delay: 250 + rk * 1100, dur: 520,
    };
  });
}

interface Node {
  id: string;
  pos: V;
  leaves: RouteRow[];
  children: Node[]; // empty → leaf (a city)
  color: string;
  out?: V; // direction the node's children head off in
}

const FAR_KM = 3200;
// (beyond FAR_KM, routes stay as single great-circle arcs)

export function bundleEdges(
  rows: RouteRow[], proj: GeoProjection, home: [number, number],
  cityPos: (k: string) => Pt, rank: (k: string) => number,
): Edge[] {
  const S = proj(home) as V;
  const edges: Edge[] = [];

  // Far destinations: plain great-circle arcs (few, and a planar curve would mislead).
  const far = rows.filter((r) => r.c.distKm > FAR_KM);
  for (const e of directEdges(far, proj, home, rank)) {
    const w = 1.6;
    edges.push({ ...e, width: w, strands: e.strands.map((st) => ({ ...st, w })), delay: 250 + rank(e.id.slice(2)) * 700 });
  }
  const near = rows.filter((r) => r.c.distKm <= FAR_KM);

  const leafNode = (r: RouteRow): Node => ({ id: `l:${r.c.key}`, pos: cityPos(r.c.key) as V, leaves: [r], children: [], color: inkFor(r.c.region.color) });
  const weight = (ns: { leaves: RouteRow[] }) => ns.leaves.reduce((s, r) => s + r.n, 0);
  const centroid = (leaves: RouteRow[]): V => {
    let x = 0, y = 0, w = 0;
    for (const r of leaves) { const p = cityPos(r.c.key); x += p[0] * r.n; y += p[1] * r.n; w += r.n; }
    return [x / w, y / w];
  };
  // Below this distance from Split a junction would sit under the hub ring.
  const MIN_D = 1.1;

  // 1. Country trunks: one line per country, splitting near its cities.
  const byCountry = new Map<string, RouteRow[]>();
  for (const r of near) byCountry.set(r.c.country.code, [...(byCountry.get(r.c.country.code) ?? []), r]);
  const items: Node[] = [];
  for (const [code, list] of byCountry) {
    if (list.length === 1) { items.push(leafNode(list[0])); continue; }
    const C = centroid(list);
    const dC = len(sub(C, S));
    const dMin = Math.min(...list.map((r) => len(sub(cityPos(r.c.key) as V, S))));
    // Split just before the country's own cluster of cities: back from the
    // centroid by ~1.3× the cluster's radius, never past the nearest city and
    // never closer to Split than half-way.
    const R = Math.max(...list.map((r) => len(sub(cityPos(r.c.key) as V, C))));
    const d = Math.min(0.92 * dMin, Math.max(0.5 * dC, dC - 1.3 * R));
    if (d < MIN_D) { items.push(...list.map(leafNode)); continue; }
    items.push({ id: `c:${code}`, pos: add(S, mul(norm(sub(C, S)), d)), leaves: list, children: list.map(leafNode), color: inkFor(list[0].c.region.color) });
  }

  // 2. Corridors, recursively: from a point P, items whose bearings are close
  //    share one trunk to a junction; from that junction the same rule applies
  //    again, so routes split gradually like a river delta. Country trunks are
  //    atomic.
  const MAX_SPREAD = (24 * Math.PI) / 180;
  let kid = 0;
  const cluster = (P: V, list: Node[], level: number): Node[] => {
    if (list.length < 2 || level > 3) return list;
    const withAng = list.map((n) => ({ n, a: angle(sub(n.pos, P)), d: len(sub(n.pos, P)) })).sort((a, b) => a.a - b.a);
    // Start the sweep in the widest angular gap so no cluster is cut at ±180°.
    let gapAt = 0, gap = -1;
    for (let i = 0; i < withAng.length; i++) {
      const next = withAng[(i + 1) % withAng.length];
      const g = (next.a - withAng[i].a + 2 * Math.PI) % (2 * Math.PI) || (withAng.length === 1 ? 2 * Math.PI : 0);
      if (g > gap) { gap = g; gapAt = (i + 1) % withAng.length; }
    }
    const sweep = [...withAng.slice(gapAt), ...withAng.slice(0, gapAt)];
    const out: Node[] = [];
    let group: typeof withAng = [];
    const flush = () => {
      // Very close items don't hold a corridor back: they branch off directly.
      const ds = group.map((g) => g.d).sort((a, b) => a - b);
      const med = ds[Math.floor(ds.length / 2)] ?? 0;
      const members = group.filter((g) => g.d >= 0.45 * med);
      out.push(...group.filter((g) => g.d < 0.45 * med).map((g) => g.n));
      const d = 0.55 * Math.min(...members.map((g) => g.d));
      if (members.length < 2 || d < MIN_D) { out.push(...members.map((g) => g.n)); group = []; return; }
      const leaves = members.flatMap((g) => g.n.leaves);
      const J = add(P, mul(norm(sub(centroid(leaves), P)), d));
      out.push({
        id: `k${level}-${kid++}:${leaves.map((r) => r.c.key).sort().join('+')}`, pos: J, leaves,
        children: cluster(J, members.map((g) => g.n), level + 1),
        color: members[0].n.color,
      });
      group = [];
    };
    for (const it of sweep) {
      if (group.length && Math.abs(angDiff(it.a, group[0].a)) > MAX_SPREAD) flush();
      group.push(it);
    }
    flush();
    return out;
  };
  const top = cluster(S, items, 0);

  // 3. Directions: each internal node heads towards the weighted centroid of its leaves.
  const setOut = (n: Node) => {
    if (!n.children.length) return;
    n.out = norm(sub(centroid(n.leaves), n.pos));
    n.children.forEach(setOut);
  };
  top.forEach(setOut);

  // 4. Edges with tangent continuity (a branch leaves its junction along the
  //    trunk), drawn as one strand per region. Strands are ordered across the
  //    edge by where their destinations lie (left to right), so they peel off
  //    at the junction without crossing; each strand starts at the offset its
  //    region had in the parent edge and eases to its own place.
  const emit = (from: V, fromDir: V | null, child: Node, depth: number, swirl: number, parentOff: Map<string, number> | null) => {
    const L = len(sub(child.pos, from));
    const straight = norm(sub(child.pos, from));
    const t0 = fromDir ?? rot(straight, swirl);
    const p1 = add(from, mul(t0, L * 0.38));
    const t1 = child.out ?? norm(sub(child.pos, p1));
    const p2 = sub(child.pos, mul(t1, L * 0.34));
    const n = weight(child);
    const rk = Math.min(...child.leaves.map((r) => rank(r.c.key)));
    const starts = [200, 560, 860, 1120, 1340, 1520];
    const durs = [420, 340, 300, 280, 260, 240];
    const pts = bezier(from, p1, p2, child.pos);

    const isLeaf = !child.children.length;
    const byReg = new Map<string, RouteRow[]>();
    for (const r of child.leaves) byReg.set(r.c.region.id, [...(byReg.get(r.c.region.id) ?? []), r]);
    const nrmEnd: V = [-t1[1], t1[0]];
    const groups = [...byReg.entries()].map(([region, list]) => {
      const nn = list.reduce((a, r) => a + r.n, 0);
      const side = isLeaf ? 0 : (() => { const c = sub(centroid(list), child.pos); return c[0] * nrmEnd[0] + c[1] * nrmEnd[1]; })();
      return { region, list, n: nn, w: isLeaf ? leafWidth(nn) : strandWidth(nn), side, color: inkFor(list[0].c.region.color) };
    }).sort((a, b) => a.side - b.side);
    const total = groups.reduce((a, g) => a + g.w, 0) + GAP * (groups.length - 1);
    let acc = -total / 2;
    const strands: Strand[] = groups.map((g) => {
      const o1 = acc + g.w / 2;
      acc += g.w + GAP;
      return { region: g.region, color: g.color, n: g.n, w: g.w, o0: parentOff?.get(g.region) ?? o1, o1: isLeaf ? 0 : o1, leaves: new Set(g.list.map((r) => r.c.key)) };
    });
    edges.push({
      id: `${depth}:${child.id}`, pts, nrm: normals(pts), strands, n,
      kind: !isLeaf ? 'trunk' : depth > 0 ? 'branch' : 'direct',
      fan: !isLeaf && child.children.every((c) => !c.children.length),
      width: total, color: strands[0].color, leaves: new Set(child.leaves.map((r) => r.c.key)),
      depth, delay: starts[Math.min(depth, 5)] + rk * 300, dur: durs[Math.min(depth, 5)],
    });
    const off = new Map(strands.map((st) => [st.region, st.o1]));
    for (const g of child.children) emit(child.pos, child.out!, g, depth + 1, 0, off);
  };
  for (const n of top) emit(S, null, n, 0, SWIRL, null);

  // Thick first, so thin branches draw on top of trunks.
  return edges.sort((a, b) => b.width - a.width);
}
