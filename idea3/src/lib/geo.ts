// Projection + arc geometry. Everything is computed once in "base" coordinates
// (the whole world fitted to BASE_W px wide); the d3-zoom transform maps base → screen.
import { geoNaturalEarth1, geoInterpolate, geoPath, geoGraticule10, type GeoProjection } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';

export type Pt = [number, number];
export const BASE_W = 1000;

export function makeProjection(): { proj: GeoProjection; baseH: number } {
  // Rotated so Europe sits near the centre meridian; still a full world projection,
  // so the world view later is only a zoom-limit change (README §6).
  const proj = geoNaturalEarth1().rotate([-15, 0]).fitWidth(BASE_W, { type: 'Sphere' });
  const [[, y0], [, y1]] = geoPath(proj).bounds({ type: 'Sphere' });
  return { proj, baseH: y1 - y0 };
}

export interface BasePaths { sphere: string; land: string; borders: string; graticule: string }

export function buildBasePaths(proj: GeoProjection, topo: Topology): BasePaths {
  const path = geoPath(proj);
  const obj = topo.objects.countries as GeometryCollection;
  const land = feature(topo, obj);
  return {
    sphere: path({ type: 'Sphere' }) ?? '',
    land: path(land) ?? '',
    borders: path(mesh(topo, obj, (a, b) => a !== b)) ?? '',
    graticule: path(geoGraticule10()) ?? '',
  };
}

/** Great-circle path with an extra outward bow so short hops still read as arcs. */
export function arcPoints(proj: GeoProjection, from: Pt, to: Pt, n = 40): Pt[] {
  const interp = geoInterpolate(from, to);
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) pts.push(proj(interp(i / n)) as Pt);
  const [x0, y0] = pts[0];
  const [x1, y1] = pts[n];
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  // Normal pointing "up" the page (airline-map convention).
  let nx = -dy / len, ny = dx / len;
  if (ny > 0 || (Math.abs(ny) < 0.05 && nx > 0)) { nx = -nx; ny = -ny; }
  const bow = 0.16 * len + 0.25;
  return pts.map(([x, y], i) => {
    const s = Math.sin((Math.PI * i) / n) * bow;
    return [x + nx * s, y + ny * s];
  });
}

export interface ZT { k: number; x: number; y: number }

export function pathD(pts: Pt[], t: ZT): string {
  let d = '';
  for (let i = 0; i < pts.length; i++) {
    const x = pts[i][0] * t.k + t.x, y = pts[i][1] * t.k + t.y;
    d += (i ? 'L' : 'M') + x.toFixed(1) + ',' + y.toFixed(1);
  }
  return d;
}

export interface Pad { top: number; right: number; bottom: number; left: number }

/** Transform that fits base-coordinate points into the viewport. */
export function fitTransform(points: Pt[], w: number, h: number, pad: Pad, kMin: number, kMax: number): ZT {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of points) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const aw = Math.max(40, w - pad.left - pad.right), ah = Math.max(40, h - pad.top - pad.bottom);
  const bw = Math.max(x1 - x0, 1e-3), bh = Math.max(y1 - y0, 1e-3);
  const k = Math.max(kMin, Math.min(kMax, aw / bw, ah / bh));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { k, x: pad.left + aw / 2 - cx * k, y: pad.top + ah / 2 - cy * k };
}

/** Where the ray from `from` towards `to` leaves the inset viewport rectangle. */
export function edgePoint(from: Pt, to: Pt, r: { x0: number; y0: number; x1: number; y1: number }): Pt {
  const [fx, fy] = from;
  const dx = to[0] - fx, dy = to[1] - fy;
  let tMin = Infinity;
  if (dx > 0) tMin = Math.min(tMin, (r.x1 - fx) / dx);
  if (dx < 0) tMin = Math.min(tMin, (r.x0 - fx) / dx);
  if (dy > 0) tMin = Math.min(tMin, (r.y1 - fy) / dy);
  if (dy < 0) tMin = Math.min(tMin, (r.y0 - fy) / dy);
  if (!isFinite(tMin) || tMin < 0) tMin = 0;
  return [Math.min(r.x1, Math.max(r.x0, fx + dx * tMin)), Math.min(r.y1, Math.max(r.y0, fy + dy * tMin))];
}
