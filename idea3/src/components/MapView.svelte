<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { select } from 'd3-selection';
  import { zoom as d3zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
  import 'd3-transition';
  import { draw, fade, scale } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import type { Topology } from 'topojson-specification';
  import { type Model, type City, cityAgreements, inkFor } from '../lib/data';
  import { bundleEdges, directEdges, type Edge, type Strand, type RouteRow } from '../lib/bundle';
  import { makeProjection, buildBasePaths, pathD, fitTransform, edgePoint, BASE_W, type Pt, type ZT } from '../lib/geo';
  import { ui, reducedMotion, openCity, requestFly } from '../lib/state.svelte';
  import { t, plural, nm } from '../lib/i18n';

  let { model, topo, padBottom = 0 }: { model: Model; topo: Topology; padBottom?: number } = $props();

  // ── static geometry (base coordinates) ───────────────────────────────────
  const { proj, baseH } = makeProjection();
  const base = buildBasePaths(proj, untrack(() => topo));
  const m = untrack(() => model);
  const home = m.home;
  const splitB = proj([home.lon, home.lat]) as Pt;
  const cityB = new Map<string, Pt>();
  for (const c of m.cities) cityB.set(c.key, proj([c.lon, c.lat]) as Pt);
  const N = m.cities.length;
  const distRank = new Map(m.cities.map((c, i) => [c.key, i / Math.max(1, N - 1)]));
  const regions = [...m.data.regions].sort((a, b) => a.order - b.order);
  const NON_EU = '#F05A28';

  // ── viewport + zoom ──────────────────────────────────────────────────────
  let w = $state(0);
  let h = $state(0);
  let tf = $state<ZT>({ k: 1, x: 0, y: 0 });
  let svgEl: SVGSVGElement | undefined = $state();
  let zb: ZoomBehavior<SVGSVGElement, unknown> | null = null;
  let interacted = false;
  const isNarrow = $derived(w < 768);
  const pad = $derived({ top: isNarrow ? 64 : 96, right: isNarrow ? 40 : 48, bottom: padBottom + (isNarrow ? 18 : 56), left: isNarrow ? 30 : 48 });
  const kWorld = $derived(w && h ? Math.min(w / BASE_W, Math.max(80, h - padBottom) / baseH) * 0.92 : 1);

  const unitSet = $derived(new Set(ui.units));
  const previewUnit = $derived(ui.hoverUnit ? (m.unitById.get(ui.hoverUnit) ?? null) : null);

  interface Row { c: City; n: number; partners: number; shared: number; ink: string; previewOnly: boolean }
  const displayed = $derived.by(() => {
    const out: Row[] = [];
    for (const c of m.cities) {
      let ags = cityAgreements(c, unitSet);
      let previewOnly = false;
      if (!ags.length && previewUnit?.cityKeys.has(c.key)) { ags = c.agreements.filter((a) => a.a === previewUnit.id); previewOnly = true; }
      if (!ags.length) continue;
      const shared = ui.units.length > 1 ? new Set(ags.map((a) => a.a)).size : 0;
      out.push({ c, n: ags.length, partners: new Set(ags.map((a) => a.b)).size, shared, ink: inkFor(c.region.color), previewOnly });
    }
    return out;
  });

  // ── routes: flow tree ("bundle") or one arc per destination ("direct") ──
  // The tree is built from the committed filter only, so hovering a unit row
  // never restructures it; preview-only destinations get thin direct arcs.
  const homeLL: [number, number] = [home.lon, home.lat];
  const rankOf = (k: string) => distRank.get(k) ?? 0;
  const edges = $derived.by((): Edge[] => {
    const committed: RouteRow[] = displayed.filter((r) => !r.previewOnly).map((r) => ({ c: r.c, n: r.n }));
    const extra: RouteRow[] = displayed.filter((r) => r.previewOnly).map((r) => ({ c: r.c, n: r.n }));
    const main = ui.lines === 'direct'
      ? directEdges(committed, proj, homeLL, rankOf)
      : bundleEdges(committed, proj, homeLL, (k) => cityB.get(k)!, rankOf);
    const prev = directEdges(extra, proj, homeLL, rankOf).map((e) => ({ ...e, id: `p:${e.id}`, width: 1.4, delay: 0, dur: 300 }));
    return [...main, ...prev];
  });
  // One path per region strand, offset sideways from the edge's centre line.
  // A strand moves from its place in the parent bundle (o0) to its own place
  // (o1) over the first 45 % of the edge, so branches peel off smoothly.
  interface SItem { key: string; e: Edge; st: Strand }
  const strands = $derived(edges.flatMap((e): SItem[] => e.strands.map((st) => ({ key: `${e.id}|${st.region}`, e, st }))));
  const ease = (x: number) => x * x * (3 - 2 * x);
  function strandD(e: Edge, st: Strand, t: ZT): string {
    if (st.o0 === 0 && st.o1 === 0) return pathD(e.pts, t);
    const N = e.pts.length;
    let d = '';
    for (let i = 0; i < N; i++) {
      const o = st.o0 + (st.o1 - st.o0) * ease(Math.min(1, i / (N - 1) / 0.45));
      const x = e.pts[i][0] * t.k + t.x + e.nrm[i][0] * o;
      const y = e.pts[i][1] * t.k + t.y + e.nrm[i][1] * o;
      d += (i ? 'L' : 'M') + x.toFixed(1) + ',' + y.toFixed(1);
    }
    return d;
  }
  const strandPaths = $derived(new Map(strands.map((s) => [s.key, strandD(s.e, s.st, tf)])));
  const arrive = $derived.by(() => {
    const mm = new Map<string, number>();
    for (const e of edges) for (const k of e.leaves) mm.set(k, Math.max(mm.get(k) ?? 0, e.delay + e.dur));
    return mm;
  });

  function fitPoints(keys: string[]): Pt[] {
    return [splitB, ...keys.map((k) => cityB.get(k)!).filter(Boolean)];
  }
  /** Europe-framed "fit to routes": world destinations stay as edge indicators. */
  function fitVisibleT(): ZT {
    const vis = displayed.map((r) => r.c);
    const eu = vis.filter((c) => c.region.id !== 'svijet');
    const keys = (eu.length ? eu : vis).map((c) => c.key);
    return fitTransform(fitPoints(keys), w, h, pad, kWorld, kWorld * 40);
  }
  // Reference zoom for label density / edge indicators: the all-of-UNIST Europe frame.
  const kEurope = $derived.by(() => {
    if (!w || !h) return 1;
    const keys = m.cities.filter((c) => c.region.id !== 'svijet').map((c) => c.key);
    return fitTransform(fitPoints(keys), w, h, pad, 0, Infinity).k;
  });

  function setTransform(target: ZT, duration: number) {
    if (!svgEl || !zb) return;
    const zt = zoomIdentity.translate(target.x, target.y).scale(target.k);
    if (duration > 0) select(svgEl).transition().duration(duration).call(zb.transform, zt);
    else select(svgEl).call(zb.transform, zt);
  }

  $effect(() => {
    if (!svgEl || !w || !h) return;
    const kw = kWorld, ke = kEurope;
    untrack(() => {
      if (!zb) {
        zb = d3zoom<SVGSVGElement, unknown>().on('zoom', (e) => {
          tf = { k: e.transform.k, x: e.transform.x, y: e.transform.y };
          if (e.sourceEvent) interacted = true;
        });
        select(svgEl!).call(zb).on('dblclick.zoom', null);
      }
      zb.extent([[0, 0], [w, h]])
        .scaleExtent([kw, ke * 10])
        .translateExtent([[-BASE_W * 0.2, -baseH * 0.15], [BASE_W * 1.2, baseH * 1.15]]);
      if (!interacted && !ui.city) setTransform(fitVisibleT(), 0);
    });
  });

  // Fly requests from the panel / search / hash.
  $effect(() => {
    const req = ui.flyTo;
    if (!req || !w) return;
    untrack(() => {
      const pts = fitPoints(req.keys);
      const target = fitTransform(pts, w, h, pad, kWorld, kEurope * 2.6);
      interacted = true;
      setTransform(target, reducedMotion.on ? 0 : 950);
    });
  });

  const zoomBy = (f: number) => svgEl && zb && select(svgEl).transition().duration(reducedMotion.on ? 0 : 300).call(zb.scaleBy, f);
  const fitAll = () => setTransform(fitVisibleT(), reducedMotion.on ? 0 : 750);

  // ── projection helpers ───────────────────────────────────────────────────
  const S = (p: Pt): Pt => [p[0] * tf.k + tf.x, p[1] * tf.k + tf.y];
  const zoomRatio = $derived(tf.k / kEurope);
  const dotR = (r: Row) => Math.min(9, 3 + 1.9 * Math.sqrt(r.partners - 1)) * Math.min(1.35, Math.max(0.85, Math.pow(zoomRatio, 0.25)));

  const focusKey = $derived(ui.hoverCity ?? ui.city);
  function isActive(key: string) {
    if (previewUnit) return previewUnit.cityKeys.has(key);
    if (focusKey) return key === focusKey;
    return true;
  }
  const isFocus = (key: string) => key === ui.hoverCity || key === ui.city;
  function edgeActive(e: { leaves: Set<string> }) {
    if (previewUnit) { for (const k of e.leaves) if (previewUnit.cityKeys.has(k)) return true; return false; }
    if (focusKey) return e.leaves.has(focusKey);
    return true;
  }
  const edgeFocus = (e: { leaves: Set<string> }) => !!focusKey && e.leaves.has(focusKey);

  // Semantic detail: at Europe zoom with many destinations, the final branches
  // (junction → city) fade out and trunks end in a junction marker. They come
  // back when zoomed in, for a hovered/selected city, for a previewed unit, or
  // when the filter leaves few destinations.
  const BRANCH_ZOOM = 1.6, BRANCH_MIN_DEST = 30;
  const compact = $derived(ui.lines === 'bundle' && zoomRatio < BRANCH_ZOOM && displayed.length > BRANCH_MIN_DEST);
  const collapsed = (e: Edge, st: Strand) =>
    compact && e.kind === 'branch' && !edgeFocus(st) && !(previewUnit && edgeActive(st));
  const junctions = $derived(
    compact
      ? edges.filter((e) => e.kind === 'trunk' && e.fan).map((e) => {
          const p = S(e.pts[e.pts.length - 1]);
          return { id: e.id, x: p[0], y: p[1], r: Math.min(3.2, Math.max(2, e.width / 2)), e };
        })
      : [],
  );

  // ── intro + transitions ──────────────────────────────────────────────────
  let introPhase = $state(true);
  // After the intro, newly added routes grow out quickly, trunks first.
  const later = (e: Edge) => ({ delay: e.depth * 140 + rankOf([...e.leaves][0]) * 160, dur: 340 });
  function arcIn(node: SVGPathElement, { e }: { e: Edge }) {
    if (reducedMotion.on) return fade(node, { duration: 350 });
    const t = introPhase ? { delay: e.delay, dur: e.dur } : later(e);
    return draw(node, { delay: t.delay, duration: t.dur, easing: cubicOut });
  }
  function casingIn(node: SVGPathElement, { e }: { e: Edge }) {
    if (reducedMotion.on) return fade(node, { duration: 350 });
    const t = introPhase ? { delay: e.delay, dur: e.dur } : later(e);
    return fade(node, { delay: t.delay, duration: t.dur });
  }
  function dotIn(node: Element, { key }: { key: string }) {
    if (reducedMotion.on) return fade(node, { duration: 350 });
    const at = introPhase ? (arrive.get(key) ?? 600) - 60 : 300;
    return scale(node, { delay: at, duration: 260, start: 0.2, easing: cubicOut });
  }

  const pathEls: Record<string, SVGPathElement | null> = {};
  function reg(node: SVGPathElement, key: string) {
    pathEls[key] = node;
    return { destroy() { if (pathEls[key] === node) pathEls[key] = null; } };
  }
  let travellers = $state<{ key: string; x: number; y: number; color: string }[]>([]);
  onMount(() => {
    if (reducedMotion.on) { introPhase = false; return; }
    const t0 = performance.now();
    const total = Math.max(...edges.map((e) => e.delay + e.dur)) + 80;
    let raf = 0;
    const step = (now: number) => {
      const el = now - t0;
      const out: typeof travellers = [];
      // A dot travels once along each single great-circle arc (direct routes / far destinations).
      for (const e of edges) {
        if (!e.id.startsWith('d:')) continue;
        const p = (el - e.delay) / e.dur;
        const path = pathEls[`${e.id}|${e.strands[0].region}`];
        if (p > 0 && p < 1 && path) {
          const pt = path.getPointAtLength(cubicOut(p) * path.getTotalLength());
          out.push({ key: e.id, x: pt.x, y: pt.y, color: e.color });
        }
      }
      travellers = out;
      if (el < total) raf = requestAnimationFrame(step);
      else { travellers = []; introPhase = false; }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  });

  // ── labels (semantic density + greedy collision) ─────────────────────────
  interface Box { x0: number; y0: number; x1: number; y1: number }
  const overlap = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  const labels = $derived.by(() => {
    if (!w) return [];
    const budget = Math.max(7, Math.round(11 * Math.pow(zoomRatio, 1.9)));
    const [sx, sy] = S(splitB);
    const placed: Box[] = [{ x0: sx - 10, y0: sy - 10, x1: sx + 10, y1: sy + 26 }];
    const prio = (r: Row) => (isFocus(r.c.key) ? 1e6 : 0) + r.n * 10 + r.partners;
    const order = [...displayed].sort((a, b) => prio(b) - prio(a));
    const out: { key: string; text: string; x: number; y: number; anchor: string; strong: boolean; dim: boolean }[] = [];
    let count = 0;
    for (const row of order) {
      const forced = isFocus(row.c.key);
      if (!forced && count >= budget) continue;
      if (previewUnit && !previewUnit.cityKeys.has(row.c.key)) continue;
      const [x, y] = S(cityB.get(row.c.key)!);
      if (x < 0 || y < 0 || x > w || y > h - padBottom) continue;
      const text = nm(row.c.name);
      const tw = text.length * (forced ? 7.2 : 6.5) + 4, th = 14, r = dotR(row) + 3;
      const cands: [number, number, string][] = [[x + r, y - th / 2, 'start'], [x - r - tw, y - th / 2, 'end'], [x - tw / 2, y - r - th, 'middle'], [x - tw / 2, y + r, 'middle']];
      for (const [lx, ly, anchor] of cands) {
        const box = { x0: lx, y0: ly, x1: lx + tw, y1: ly + th };
        if (forced || !placed.some((o) => overlap(o, box))) {
          placed.push(box);
          count++;
          out.push({ key: row.c.key, text, x: anchor === 'start' ? lx : anchor === 'end' ? lx + tw : lx + tw / 2, y: ly + th - 3.5, anchor, strong: forced, dim: !isActive(row.c.key) });
          break;
        }
      }
    }
    return out;
  });

  // ── off-map edge indicators (README §6) ──────────────────────────────────
  interface Ind { code: string; label: string; aria: string; x: number; y: number; angle: number; edge: 'l' | 'r' | 't' | 'b'; keys: string[]; color: string }
  const offMap = $derived.by(() => {
    if (!w || !h || zoomRatio > 1.45) return [] as Ind[];
    const bottom = h - padBottom;
    const groups = new Map<string, { rows: Row[]; pts: Pt[] }>();
    for (const row of displayed) {
      if (row.c.region.id !== 'svijet') continue; // only non-European destinations (README §6)
      const p = S(cityB.get(row.c.key)!);
      if (p[0] >= 4 && p[0] <= w - 4 && p[1] >= 4 && p[1] <= bottom - 4) continue;
      const g = groups.get(row.c.country.code) ?? { rows: [], pts: [] };
      g.rows.push(row); g.pts.push(p);
      groups.set(row.c.country.code, g);
    }
    const s = S(splitB);
    // keep clear of the title (mobile) and the legend / zoom buttons (desktop)
    const rect = { x0: isNarrow ? 10 : 70, y0: isNarrow ? 70 : 12, x1: w - 10, y1: bottom - (isNarrow ? 10 : 60) };
    const items: Ind[] = [];
    for (const [code, g] of groups) {
      const mx = g.pts.reduce((a, p) => a + p[0], 0) / g.pts.length;
      const my = g.pts.reduce((a, p) => a + p[1], 0) / g.pts.length;
      const [ex, ey] = edgePoint(s, [mx, my], rect);
      const d = { l: ex - rect.x0, r: rect.x1 - ex, t: ey - rect.y0, b: rect.y1 - ey };
      const edge = (Object.entries(d).sort((a, b) => a[1] - b[1])[0][0]) as Ind['edge'];
      const partners = g.rows.reduce((a, r) => a + r.partners, 0);
      const country = g.rows[0].c.country;
      items.push({
        code, x: ex, y: ey, edge, angle: (Math.atan2(my - s[1], mx - s[0]) * 180) / Math.PI,
        label: `${nm(country.name)} · ${partners}`,
        aria: `${nm(country.name)}: ${plural(partners, 'p_partner')}, ${t('offMapTitle')}`,
        keys: g.rows.map((r) => r.c.key), color: g.rows[0].ink,
      });
    }
    // Spread indicators that share an edge so they don't overlap.
    for (const edge of ['l', 'r', 't', 'b'] as const) {
      const vertical = edge === 'l' || edge === 'r';
      const list = items.filter((i) => i.edge === edge).sort((a, b) => (vertical ? a.y - b.y : a.x - b.x));
      const gap = vertical ? 30 : 120;
      for (let i = 1; i < list.length; i++) {
        if (vertical && list[i].y - list[i - 1].y < gap) list[i].y = list[i - 1].y + gap;
        if (!vertical && list[i].x - list[i - 1].x < gap) list[i].x = list[i - 1].x + gap;
      }
      const max = vertical ? rect.y1 - 14 : rect.x1 - 60;
      for (let i = list.length - 1; i >= 0; i--) {
        const next = i < list.length - 1 ? (vertical ? list[i + 1].y : list[i + 1].x) - gap : max;
        if (vertical) list[i].y = Math.min(list[i].y, next, max); else list[i].x = Math.min(list[i].x, next, max);
      }
    }
    return items;
  });

  function showOffMap(ind: Ind) {
    // Zoom out far enough to show Europe *and* the far destination(s).
    const eu = displayed.filter((r) => r.c.region.id !== 'svijet').map((r) => r.c.key);
    const pts = fitPoints([...eu, ...ind.keys]);
    const target = fitTransform(pts, w, h, pad, kWorld, kEurope * 1.5);
    interacted = true;
    setTransform(target, reducedMotion.on ? 0 : 1300);
    if (ind.keys.length === 1) openCity(ind.keys[0], { fly: false });
  }

  // ── tooltip ──────────────────────────────────────────────────────────────
  let tip = $state<{ x: number; y: number; text: string } | null>(null);
  let wrapEl: HTMLDivElement | undefined = $state();
  function tipText(r: Row) {
    return `${t('hubName')} → ${nm(r.c.name)} · ${plural(r.partners, 'p_uni')} · ${plural(r.n, 'p_agreement')}`;
  }
  function hoverRow(r: Row, e: PointerEvent | FocusEvent) {
    ui.hoverCity = r.c.key;
    const rect = wrapEl!.getBoundingClientRect();
    if ('clientX' in e) tip = { x: e.clientX - rect.left, y: e.clientY - rect.top, text: tipText(r) };
    else { const [x, y] = S(cityB.get(r.c.key)!); tip = { x, y, text: tipText(r) }; }
  }
  function leaveRow() { ui.hoverCity = null; tip = null; }
  function activate(r: Row) { tip = null; openCity(r.c.key); }

  const ariaCity = (r: Row) => `${nm(r.c.name)}, ${nm(r.c.country.name)} (${r.c.country.eu ? t('eu') : t('nonEu')}, ${nm(r.c.region.name)}): ${plural(r.partners, 'p_uni')}, ${plural(r.n, 'p_agreement')}`;
</script>

<div class="map" bind:this={wrapEl} bind:clientWidth={w} bind:clientHeight={h}>
  <svg bind:this={svgEl} width={w} height={h} role="img" aria-label={t('mapLabel')}>
    <g transform="translate({tf.x},{tf.y}) scale({tf.k})">
      <path class="sphere" d={base.sphere} />
      <path class="graticule" d={base.graticule} />
      <path class="land" d={base.land} />
      <path class="borders" d={base.borders} />
    </g>

    <g class="routes" class:has-focus={!!focusKey || !!previewUnit} aria-hidden="true">
      {#each strands as { key, e, st } (key)}
        <path class="casing" class:active={edgeActive(st)} class:collapsed={collapsed(e, st)} d={strandPaths.get(key)} stroke-width={st.w + 2.6} in:casingIn|global={{ e }} out:fade|global={{ duration: reducedMotion.on ? 0 : 160 }} />
      {/each}
      {#each strands as { key, e, st } (key)}
        <path
          class="arc"
          class:active={edgeActive(st)}
          class:focus={edgeFocus(st)}
          class:preview={e.id.startsWith('p:')}
          class:leaf={e.strands.length === 1 && st.w < 2.7}
          class:far={ui.lines === 'bundle' && e.id.startsWith('d:')}
          class:collapsed={collapsed(e, st)}
          d={strandPaths.get(key)}
          stroke={st.color}
          stroke-width={st.w + (edgeFocus(st) ? 1 : 0)}
          use:reg={key}
          in:arcIn|global={{ e }}
          out:fade|global={{ duration: reducedMotion.on ? 0 : 160 }}
        />
      {/each}
    </g>

    <g class="junctions" class:has-focus={!!focusKey || !!previewUnit} aria-hidden="true">
      {#each junctions as j (j.id)}
        <circle class="junction" class:active={edgeActive(j.e)} cx={j.x} cy={j.y} r={j.r} in:fade={{ duration: reducedMotion.on ? 0 : 200 }} out:fade={{ duration: reducedMotion.on ? 0 : 150 }} />
      {/each}
    </g>

    {#each travellers as tr (tr.key)}
      <circle class="traveller" cx={tr.x} cy={tr.y} r="2.6" fill={tr.color} />
    {/each}

    <g class="cities">
      {#each displayed as row (row.c.key)}
        {@const p = S(cityB.get(row.c.key)!)}
        {@const r = dotR(row)}
        <g
          class="city"
          class:dim={!isActive(row.c.key)}
          class:focus={isFocus(row.c.key)}
          role="button"
          tabindex="0"
          aria-label={ariaCity(row)}
          aria-pressed={ui.city === row.c.key}
          onpointerenter={(e) => hoverRow(row, e)}
          onpointermove={(e) => hoverRow(row, e)}
          onpointerleave={leaveRow}
          onfocus={(e) => hoverRow(row, e)}
          onblur={leaveRow}
          onclick={() => activate(row)}
          onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(row); } }}
        >
          <circle class="hit" cx={p[0]} cy={p[1]} r={Math.max(r + 6, 11)} />
          <circle
            class="dot"
            cx={p[0]} cy={p[1]} r={r + (isFocus(row.c.key) ? 1.5 : 0)}
            fill={row.c.country.eu ? '#fff' : NON_EU}
            stroke={row.ink}
            in:dotIn|global={{ key: row.c.key }}
          />
          {#if row.shared > 1}
            <g class="badge" transform="translate({p[0] + r + 1},{p[1] - r - 9})">
              <rect width="15" height="12" rx="6" />
              <text x="7.5" y="9">{row.shared}</text>
            </g>
          {/if}
        </g>
      {/each}
    </g>

    <g class="labels" aria-hidden="true">
      {#each labels as l (l.key)}
        <text class="label" class:strong={l.strong} class:dim={l.dim} x={l.x} y={l.y} text-anchor={l.anchor}>{l.text}</text>
      {/each}
    </g>

    {#if w}
      {@const s = S(splitB)}
      <g class="hub" aria-hidden="true">
        {#if !reducedMotion.on}<circle class="pulse" cx={s[0]} cy={s[1]} r="8" />{/if}
        <circle class="hub-ring" cx={s[0]} cy={s[1]} r="7.5" />
        <text class="hub-label" x={s[0] - 4} y={s[1] + 22}>{t('hubName')}</text>
      </g>
    {/if}
  </svg>

  {#each offMap as ind (ind.code)}
    <button
      class="offmap edge-{ind.edge}"
      style="left:{ind.x}px; top:{ind.y}px; --c:{ind.color}"
      title={t('offMapTitle')}
      aria-label={ind.aria}
      onclick={() => showOffMap(ind)}
    >
      {#if ind.edge === 'l'}<span class="arrow" style="transform: rotate({ind.angle}deg)">➜</span>{/if}
      <span>{ind.label}</span>
      {#if ind.edge !== 'l'}<span class="arrow" style="transform: rotate({ind.angle}deg)">➜</span>{/if}
    </button>
  {/each}

  {#if tip}
    <div class="tip" style="left:{tip.x}px; top:{tip.y}px" role="status">{tip.text}</div>
  {/if}

  <div class="title">
    <h1>{t('title')}</h1>
    <p>{t('subtitle')}</p>
    <span class="demo" title={t('demoBadgeTitle')}>{t('demoBadge')}</span>
    <div class="lines-toggle" role="group" aria-label={t('linesLabel')}>
      <button aria-pressed={ui.lines === 'bundle'} onclick={() => (ui.lines = 'bundle')}>{t('linesBundle')}</button>
      <button aria-pressed={ui.lines === 'direct'} onclick={() => (ui.lines = 'direct')}>{t('linesDirect')}</button>
    </div>
  </div>

  <div class="controls" style={isNarrow ? '' : `bottom:${padBottom + 16}px`}>
    <button onclick={() => zoomBy(1.6)} aria-label={t('zoomIn')} title={t('zoomIn')}>+</button>
    <button onclick={() => zoomBy(1 / 1.6)} aria-label={t('zoomOut')} title={t('zoomOut')}>−</button>
    <button onclick={fitAll} aria-label={t('fit')} title={t('fit')} class="fit">⤢</button>
  </div>

  {#if !isNarrow}
    <div class="legend" aria-hidden="true">
      <span class="key"><i class="eu"></i>{t('legendEu')}</span>
      <span class="key"><i class="noneu"></i>{t('legendNonEu')}</span>
      {#each regions as r (r.id)}
        <span class="key"><i class="line" style="background:{inkFor(r.color)}"></i>{nm(r.name)}</span>
      {/each}
    </div>
  {/if}
</div>

<style>
  .map { position: relative; width: 100%; height: 100%; overflow: hidden; background: var(--sea); touch-action: none; }
  svg { display: block; cursor: grab; user-select: none; -webkit-user-select: none; }
  svg:active { cursor: grabbing; }
  .sphere { fill: var(--sea); }
  .graticule { fill: none; stroke: var(--graticule); stroke-width: 0.6; vector-effect: non-scaling-stroke; }
  .land { fill: var(--land); stroke: var(--coast); stroke-width: 0.6; vector-effect: non-scaling-stroke; }
  .borders { fill: none; stroke: var(--border); stroke-width: 0.7; vector-effect: non-scaling-stroke; stroke-linejoin: round; }

  /* Routes are not interactive: only destination dots and list rows respond. */
  .routes { pointer-events: none; }
  .arc { fill: none; stroke-linecap: round; stroke-linejoin: round; opacity: 0.85; transition: opacity 0.2s, stroke-width 0.2s; }
  .arc.preview { stroke-dasharray: 3 4; }
  .arc.leaf { opacity: 0.7; }
  /* Long-haul arcs in the bundled view: present, but quieter than European routes. */
  .arc.far { opacity: 0.45; }
  .casing { fill: none; stroke: var(--land-halo); stroke-linecap: round; opacity: 0.9; transition: opacity 0.2s; }
  .has-focus .arc { opacity: 0.1; }
  .has-focus .casing { opacity: 0; }
  .has-focus .arc.active { opacity: 0.9; }
  .has-focus .casing.active { opacity: 0.9; }
  .arc.focus { opacity: 1 !important; }
  .arc.collapsed, .casing.collapsed { opacity: 0 !important; }
  /* Solid, small and unringed, so a junction never reads as a destination dot. */
  .junction { fill: var(--ink); stroke: var(--land-halo); stroke-width: 1; opacity: 0.75; transition: opacity 0.2s; pointer-events: none; }
  .junctions.has-focus .junction { opacity: 0.15; }
  .junctions.has-focus .junction.active { opacity: 0.9; }

  .traveller { pointer-events: none; }

  .city { cursor: pointer; outline: none; }
  .city .hit { fill: transparent; }
  .dot { stroke-width: 1.8; transform-box: fill-box; transform-origin: center; transition: opacity 0.2s; }
  .city.dim .dot { opacity: 0.3; }
  .city.focus .dot { stroke: var(--ink); stroke-width: 2.4; }
  .city:focus-visible .dot { stroke: var(--focus); stroke-width: 3; }
  .badge rect { fill: var(--ink); }
  .badge text { fill: #fff; font-size: 9px; font-weight: 700; text-anchor: middle; }

  .label { font-size: 11.5px; font-weight: 600; fill: var(--ink); paint-order: stroke; stroke: var(--land-halo); stroke-width: 3px; stroke-linejoin: round; pointer-events: none; transition: opacity 0.2s; }
  .label.strong { font-size: 13px; font-weight: 800; }
  .label.dim { opacity: 0.35; }

  .hub-ring { fill: var(--bg); stroke: var(--ink); stroke-width: 3.5; }
  .pulse { fill: none; stroke: var(--ink); stroke-width: 2; transform-box: fill-box; transform-origin: center; animation: pulse 2.4s ease-out infinite; }
  @keyframes pulse { 0% { transform: scale(1); opacity: 0.55; } 100% { transform: scale(3.2); opacity: 0; } }
  .hub-label { font-size: 15px; font-weight: 800; fill: var(--ink); paint-order: stroke; stroke: var(--land-halo); stroke-width: 3.5px; stroke-linejoin: round; letter-spacing: 0.01em; }

  .offmap {
    position: absolute; z-index: 3; display: flex; align-items: center; gap: 6px; white-space: nowrap;
    padding: 5px 10px; border-radius: 999px; border: 1.5px solid var(--c); background: rgba(255, 255, 255, 0.92);
    color: var(--ink); font: 600 12.5px/1 var(--font); cursor: pointer; box-shadow: 0 1px 4px rgba(20, 33, 61, 0.15);
  }
  .offmap:hover, .offmap:focus-visible { background: #fff; box-shadow: 0 2px 10px rgba(20, 33, 61, 0.25); }
  .offmap .arrow { display: inline-block; color: var(--c); font-size: 13px; }
  .edge-r { transform: translate(-100%, -50%); }
  .edge-l { transform: translate(0, -50%); }
  .edge-t { transform: translate(-50%, 0); }
  .edge-b { transform: translate(-50%, -100%); }

  .tip {
    position: absolute; transform: translate(12px, -130%); pointer-events: none; white-space: nowrap;
    background: var(--ink); color: #fff; font: 600 12.5px/1.3 var(--font); padding: 6px 9px; border-radius: 6px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2); z-index: 5;
  }

  .title { position: absolute; top: 18px; left: 22px; pointer-events: none; }
  .title h1 { margin: 0; font: 800 28px/1.05 var(--font-display); font-stretch: 118%; color: var(--ink); letter-spacing: -0.01em; }
  .title p { margin: 4px 0 0; font-size: 13px; color: var(--ink-soft); }
  .demo {
    pointer-events: auto; display: inline-block; margin-top: 8px; padding: 3px 8px; border-radius: 4px;
    background: #FFF4D6; border: 1px solid #E2C46E; color: #6B5313; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; cursor: help;
  }

  .lines-toggle {
    pointer-events: auto; display: flex; width: fit-content; margin-top: 10px; padding: 3px; gap: 2px;
    background: rgba(255, 255, 255, 0.85); border: 1px solid var(--line); border-radius: 999px;
  }
  .lines-toggle button {
    border: 0; background: none; padding: 5px 11px; border-radius: 999px; cursor: pointer;
    font: 600 12px/1 var(--font); color: var(--ink-soft);
  }
  .lines-toggle button[aria-pressed='true'] { background: var(--ink); color: #fff; }
  .controls { position: absolute; left: 22px; bottom: 22px; display: flex; flex-direction: column; gap: 6px; }
  .controls button {
    width: 36px; height: 36px; border-radius: 8px; border: 1px solid var(--line); background: #fff; color: var(--ink);
    font: 600 20px/1 var(--font); cursor: pointer; box-shadow: 0 1px 3px rgba(20, 33, 61, 0.12);
  }
  .controls button.fit { font-size: 17px; }
  .controls button:hover { background: var(--bg); }

  .legend {
    position: absolute; right: 16px; bottom: 14px; display: flex; flex-wrap: wrap; gap: 4px 12px; justify-content: flex-end;
    max-width: 60%; font-size: 11.5px; color: var(--ink-soft); background: rgba(243, 239, 230, 0.85); padding: 6px 10px; border-radius: 6px;
  }
  .key { display: inline-flex; align-items: center; gap: 5px; }
  .key i { display: inline-block; }
  .key .eu, .key .noneu { width: 9px; height: 9px; border-radius: 50%; border: 1.8px solid var(--ink); background: #fff; }
  .key .noneu { background: #F05A28; }
  .key .line { width: 16px; height: 3px; border-radius: 2px; }

  @media (max-width: 767px) {
    .title { top: 10px; left: 12px; }
    .title h1 { font-size: 20px; }
    .title p { display: none; }
    .demo { margin-top: 5px; font-size: 10px; }
    .controls { top: 10px; right: 10px; left: auto; bottom: auto; }
    .controls button { width: 40px; height: 40px; }
    .offmap { padding: 3px 7px; font-size: 11px; gap: 4px; }
  }
</style>
