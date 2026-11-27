// "Fan layout" (README §5.1): hub on the left, lines leave bundled, bend 45° up/down, run horizontally.
// Pure geometry: HubData in, coordinates out. Hub centre is (0,0).
import { path as d3path } from 'd3-path';
import type { HubData, HubStation } from './data';

export interface LStation extends HubStation {
  x: number;
  y: number;
  r: number;
  along: number; // distance from the hub along the line path
  lineId: string;
  lineIndex: number;
  index: number; // position on its line
  color: string;
  ix?: boolean; // interchange: same university on several lines
}
export interface LLine {
  id: string;
  name: string;
  color: string;
  d: string;
  pts: [number, number][]; // always 4 points (hub, corner, corner, end) so lines can morph into each other
  length: number;
  rowY: number;
  end: number;
  stations: LStation[];
  index: number;
  empty: boolean;
}
export interface Layout {
  hubR: number;
  lines: LLine[];
  interchanges: { key: string; x: number; y1: number; y2: number }[];
  complex: { stations: LStation[]; connectors: string[]; titleX: number; titleY: number } | null;
  stub: { d: string; end: [number, number] } | null;
}

export const GEO = {
  bundleGap: 7, // px between parallel lines in the bundle (line width 5)
  cornerR: 14,
  firstGap: 30, // corner → first station
  minSpacing: 62,
  maxSpacing: 124,
  alignedSpacing: 66,
  tail: 16,
  minLineRun: 120,
  rowGap: 118,
  rowGapAligned: 88,
  minR: 4.5,
  maxR: 12,
  uniMaxR: 10,
};

const SQRT2 = Math.SQRT2;

export function layoutHub(h: HubData): Layout {
  const N = h.lines.length;
  const g = GEO.bundleGap;
  const hubR = Math.max(h.kind === 'country' ? 27 : 30, ((N - 1) / 2) * g + 10);
  const rowGap = h.aligned ? GEO.rowGapAligned : GEO.rowGap;

  const maxCount = h.maxCount ?? Math.max(1, ...h.lines.flatMap((l) => l.stations.map((s) => s.count)));
  const maxR = h.stationMode === 'uni' ? GEO.uniMaxR : GEO.maxR;
  const radius = (n: number) => GEO.minR + (maxR - GEO.minR) * Math.sqrt(Math.min(1, n / maxCount));

  // rows: (i - (N-1)/2) * rowGap — even N has no middle row (like the video), odd N has a straight middle line
  const rows = h.lines.map((_, i) => ({ y0: (i - (N - 1) / 2) * g, rowY: (i - (N - 1) / 2) * rowGap }));
  const upper = rows.map((r, i) => (r.rowY < -0.01 ? i : -1)).filter((i) => i >= 0);
  const lower = rows.map((r, i) => (r.rowY > 0.01 ? i : -1)).filter((i) => i >= 0);
  const innerUp = upper.length ? Math.max(...upper) : -1;
  const innerLow = lower.length ? Math.min(...lower) : -1;
  const rank = (i: number) => (rows[i].rowY < -0.01 ? innerUp - i : rows[i].rowY > 0.01 ? i - innerLow : 0);
  const maxRank = Math.max(0, ...h.lines.map((_, i) => rank(i)));
  // corner x of the innermost diagonal; outer lines bend earlier so the perpendicular gap stays `g`
  const B = hubR + 16 + maxRank * g * (SQRT2 - 1);

  type Geo = { x1: number; x2: number; y0: number; rowY: number; start: number; fullEnd?: number };
  const geo: Geo[] = rows.map((r, i) => {
    let x1 = B;
    let x2 = B;
    if (r.rowY < -0.01) {
      const c = B + rows[innerUp].y0 - rank(i) * g * SQRT2; // x + y = c
      x1 = c - r.y0;
      x2 = c - r.rowY;
    } else if (r.rowY > 0.01) {
      const c = B - rows[innerLow].y0 - rank(i) * g * SQRT2; // x - y = c
      x1 = c + r.y0;
      x2 = c + r.rowY;
    }
    return { x1, x2, y0: r.y0, rowY: r.rowY, start: x2 + GEO.firstGap };
  });

  // station x positions
  const xs: number[][] = [];
  if (h.aligned) {
    const colStart = Math.max(...geo.map((q) => q.start), 0);
    h.lines.forEach((l, i) => {
      xs.push(l.stations.map((s) => colStart + (s.column ?? 0) * GEO.alignedSpacing));
      if (l.endColumn !== undefined) geo[i].fullEnd = colStart + l.endColumn * GEO.alignedSpacing + GEO.tail;
    });
  } else {
    const E = Math.max(0, ...h.lines.map((l, i) => geo[i].start + (Math.max(l.stations.length, l.full ?? 0) - 1) * GEO.minSpacing));
    // length each line has in the unfiltered view: a filtered line keeps it
    h.lines.forEach((l, i) => {
      const n = l.full ?? 0;
      if (n > 1) geo[i].fullEnd = geo[i].start + (n - 1) * Math.min(GEO.maxSpacing, (E - geo[i].start) / (n - 1)) + GEO.tail;
    });
    h.lines.forEach((l, i) => {
      const n = l.stations.length;
      const full = l.full ?? 0;
      if (full > 1 && l.stations.every((st) => st.column !== undefined)) {
        // fixed slots from the unfiltered view
        const sp = Math.min(GEO.maxSpacing, (E - geo[i].start) / (full - 1));
        xs.push(l.stations.map((st) => geo[i].start + st.column! * sp));
        return;
      }
      const sp = n > 1 ? Math.min(GEO.maxSpacing, (E - geo[i].start) / (n - 1)) : 0;
      xs.push(l.stations.map((_, k) => geo[i].start + k * sp));
    });
  }

  const lines: LLine[] = h.lines.map((l, i) => {
    const q = geo[i];
    const lastX = xs[i].length ? xs[i][xs[i].length - 1] : q.start;
    const end = Math.max(lastX + GEO.tail, q.x2 + GEO.minLineRun, q.fullEnd ?? 0);
    const pts: [number, number][] =
      Math.abs(q.rowY) < 0.01
        ? [
            [0, q.y0],
            [q.x1, q.y0],
            [q.x2, q.y0],
            [end, q.y0],
          ]
        : [
            [0, q.y0],
            [q.x1, q.y0],
            [q.x2, q.rowY],
            [end, q.rowY],
          ];
    const d = roundedPath(pts, GEO.cornerR);
    const segLen = pts.slice(1).map((p, k) => Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]));
    const length = segLen.reduce((a, b) => a + b, 0);
    const beforeRun = segLen.slice(0, -1).reduce((a, b) => a + b, 0);
    const runStartX = pts[pts.length - 2][0];
    const stations: LStation[] = l.stations.map((s, k) => ({
      ...s,
      x: xs[i][k],
      y: q.rowY,
      r: radius(s.count),
      along: beforeRun + (xs[i][k] - runStartX),
      lineId: l.id,
      lineIndex: i,
      index: k,
      color: l.color,
    }));
    return { id: l.id, name: l.name, color: l.color, d, pts, length, rowY: q.rowY, end, stations, index: i, empty: !!l.empty };
  });

  // interchanges: same university on several lines (country hub)
  const interchanges: Layout['interchanges'] = [];
  if (h.aligned) {
    const byRef = new Map<string, LStation[]>();
    for (const s of lines.flatMap((l) => l.stations)) {
      if (!byRef.has(s.refId)) byRef.set(s.refId, []);
      byRef.get(s.refId)!.push(s);
    }
    for (const [key, ss] of byRef) {
      if (ss.length < 2) continue;
      for (const s of ss) s.ix = true;
      const ys = ss.map((s) => s.y);
      interchanges.push({ key, x: ss[0].x, y1: Math.min(...ys), y2: Math.max(...ys) });
    }
  }

  // the Split "station complex": a column of faculty stations left of the hub
  let complex: Layout['complex'] = null;
  if (h.complex.length) {
    const m = h.complex.length;
    const step = 21;
    const cx = -(hubR + 74);
    const maxC = Math.max(1, ...h.complex.map((s) => s.count));
    const stations: LStation[] = h.complex.map((s, k) => ({
      ...s,
      x: cx,
      y: (k - (m - 1) / 2) * step,
      r: 3.5 + 3.5 * Math.sqrt(s.count / maxC),
      along: 0,
      lineId: 'complex',
      lineIndex: -1,
      index: k,
      color: '#14213D',
    }));
    const connectors = stations.map((s) => {
      const p = d3path();
      p.moveTo(0, 0);
      p.bezierCurveTo(-hubR - 20, 0, cx + 34, s.y, cx, s.y);
      return p.toString();
    });
    complex = { stations, connectors, titleX: cx, titleY: stations[0].y - 22 };
  }

  let stub: Layout['stub'] = null;
  if (h.stub) {
    const ex = -(hubR + 78);
    stub = { d: `M0,0H${ex}`, end: [ex, 0] };
  }

  return { hubR, lines, interchanges, complex, stub };
}

export function roundedPath(pts: [number, number][], r: number): string {
  const p = d3path();
  p.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length - 1; k++) {
    const [ax, ay] = pts[k - 1];
    const [bx, by] = pts[k];
    const [cx, cy] = pts[k + 1];
    const rr = Math.min(r, Math.hypot(bx - ax, by - ay) / 2, Math.hypot(cx - bx, cy - by) / 2);
    // collinear or zero-length segments: a plain line keeps the command sequence valid
    const cross = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
    if (rr < 0.5 || Math.abs(cross) < 1e-6) p.lineTo(bx, by);
    else p.arcTo(bx, by, cx, cy, rr);
  }
  const last = pts[pts.length - 1];
  p.lineTo(last[0], last[1]);
  return p.toString();
}
