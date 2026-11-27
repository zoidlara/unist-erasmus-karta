// SVG renderer for the subway map: intro animation, re-centre transition (README §4.5), pan/zoom, keyboard.
import { select, type Selection } from 'd3-selection';
import 'd3-transition';
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { easeBackOut, easeCubicInOut, easeQuadOut, easeCubicOut } from 'd3-ease';
import { interpolateNumber } from 'd3-interpolate';
import type { HubData } from './data';
import { layoutHub, roundedPath, GEO, type Layout, type LLine, type LStation } from './layout';
import { dur, reducedMotion } from './motion';
import { t } from './i18n';
import './subway.css';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Sel<E extends Element = any> = Selection<E, any, any, any>;

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export interface MapCallbacks {
  onStation(s: LStation): void;
  onStub(): void;
  onBack(): void;
  onClearFilter?(): void;
  onSettled?(hubKey: string): void;
}
interface Net {
  g: Sel<SVGGElement>;
  hub: HubData;
  layout: Layout;
  ox: number;
  oy: number;
  complexOpen: boolean;
  byLine: LStation[][];
}
type Anchor =
  | { type: 'station'; st: LStation; x: number; y: number }
  | { type: 'complex'; st: LStation; x: number; y: number; idx: number }
  | { type: 'stub'; x: number; y: number }
  | { type: 'hub'; x: number; y: number };

const NS = 'http://www.w3.org/2000/svg';
const LABEL_ROT = -40;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const endOf = (tr: any): Promise<void> => (tr.size && tr.size() === 0 ? Promise.resolve() : tr.end().catch(() => undefined));

export class SubwayMap {
  private svg: Sel<SVGSVGElement>;
  private root: Sel<SVGGElement>;
  private zoomB: ZoomBehavior<SVGSVGElement, unknown>;
  private net: Net | null = null;
  private token = 0;
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private W = 800;
  private H = 600;
  private ro: ResizeObserver;
  private running = false;
  private morphing = false;
  private pendingFit = false; // the viewport changed while an animation ran: re-fit once it settles
  private introRunning = false;
  private userMoved = false;
  private selected: string | null = null;
  private lastKeyboard = false;

  constructor(
    private el: HTMLElement,
    private cb: MapCallbacks,
  ) {
    this.svg = select(el)
      .append('svg')
      .attr('class', 'subway')
      .attr('role', 'group')
      .attr('aria-label', t('mapLabel'));
    this.root = this.svg.append('g').attr('class', 'camera');
    this.zoomB = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.12, 4])
      .on('zoom', (e) => {
        this.root.attr('transform', e.transform.toString());
        if (e.sourceEvent) this.userMoved = true;
      });
    this.svg.call(this.zoomB).on('dblclick.zoom', null);
    // first tap skips the intro (README §4.1)
    this.svg.on('pointerdown.skip', () => {
      if (this.introRunning) this.skip();
    });
    this.svg.on('keydown.kbd', () => (this.lastKeyboard = true)).on('pointerdown.kbd', () => (this.lastKeyboard = false));
    const r = el.getBoundingClientRect();
    this.W = r.width || 800;
    this.H = r.height || 600;
    this.ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      const changed = Math.abs(width - this.W) > 1 || Math.abs(height - this.H) > 1;
      this.W = width;
      this.H = height;
      if (!changed || !this.net || this.userMoved) return;
      if (this.running) this.pendingFit = true;
      else this.fit(false, true);
    });
    this.ro.observe(el);
  }

  destroy() {
    this.ro.disconnect();
    this.svg.interrupt();
    this.svg.remove();
  }

  setInsets(i: Insets) {
    this.insets = i;
  }

  get isIntroRunning() {
    return this.introRunning;
  }

  // ------------------------------------------------------------------ public navigation API
  async show(hub: HubData, opts: { intro?: boolean; select?: string | null } = {}) {
    const my = ++this.token;
    const sel = opts.select ?? null;
    const wasRunning = this.running;
    this.finishRunning();
    const old = this.net;

    if (old && old.hub.key === hub.key) {
      // a cancelled transition back to the hub we are on: put the camera back
      if (wasRunning && !sel) this.fit(true, true);
      this.applySelection(sel, !wasRunning || !!sel);
      return;
    }

    const layout = layoutHub(hub);
    const focusAfter = this.lastKeyboard;

    if (!old) {
      const net = this.renderNet(hub, layout, 0, 0);
      this.net = net;
      this.updateExtent();
      this.svg.call(this.zoomB.transform, this.fitTransform(true));
      if (opts.intro && !reducedMotion()) {
        this.running = this.introRunning = true;
        await this.animateDraw(net, { intro: true });
        if (my !== this.token) return;
        this.running = this.introRunning = false;
      }
      this.applySelection(sel, false);
      this.settled(hub.key);
      return;
    }

    // faculty filter on the Split hub, or only the year changed: redraw the same network in place
    if ((old.hub.kind !== 'country' && hub.kind !== 'country') || old.hub.baseKey === hub.baseKey) {
      await this.morph(old, hub, layout, sel, my);
      return;
    }

    this.running = true;
    this.userMoved = false;
    const anchor = this.findAnchor(old, hub);
    const wx = old.ox + anchor.x;
    const wy = old.oy + anchor.y;

    // ---- reduced motion: instant swap with a short cross-fade
    if (reducedMotion()) {
      old.g.classed('leaving', true).transition().duration(120).style('opacity', 0).remove();
      const net = this.renderNet(hub, layout, wx, wy);
      this.net = net;
      net.g.style('opacity', 0).transition().duration(180).style('opacity', 1);
      this.updateExtent();
      this.svg.call(this.zoomB.transform, this.fitTransform(true));
      this.running = false;
      this.applySelection(sel, false);
      if (focusAfter) this.focusHub();
      this.settled(hub.key);
      return;
    }

    // ---- 1. focus: dim everything except the path A → B
    if (anchor.type === 'complex' && !old.complexOpen) this.setComplex(old, true, false);
    old.g.classed('dim', true).classed('travel', true);
    if (anchor.type === 'station') {
      old.g.selectAll<SVGElement, any>('.line, .line-name').classed('hl', (d: any) => d.id === anchor.st.lineId);
      old.g
        .selectAll<SVGGElement, LStation>('.station')
        .classed('hl', (d) => d.lineId === anchor.st.lineId && d.index <= anchor.st.index);
    } else if (anchor.type === 'complex') {
      old.g.selectAll<SVGGElement, LStation>('.complex .station').classed('hl', (d) => d.key === anchor.st.key);
      old.g.selectAll('.complex-link').classed('hl', (_d, i) => i === anchor.idx);
      old.g.select('.complex').classed('hl', true);
    } else if (anchor.type === 'stub') {
      old.g.select('.stub').classed('hl', true);
    }
    old.g.select('.hub').classed('hl', true);
    await sleep(300);
    if (my !== this.token) return;

    // ---- 2. travel: camera rides along the line, a small train runs ahead
    const cur = this.currentTransform();
    const kTravel = Math.max(0.55, Math.min(1.3, cur.k * 1.1));
    const travelMs = anchor.type === 'hub' ? 0 : 850;
    const train = this.runTrain(old, anchor, travelMs);
    if (travelMs) {
      const camT = this.svg.transition().duration(travelMs).ease(easeCubicInOut).call(this.zoomB.transform as any, this.centerTransform(wx, wy, kTravel));
      await Promise.all([endOf(camT), train]);
      if (my !== this.token) return;
    }

    // ---- 3. transform: B grows into a hub ring, the old network fades
    const newR = layout.hubR;
    old.g.classed('leaving', true);
    const { keep, grow } = this.markAnchor(old, anchor);
    const fadeT = old.g
      .selectAll<SVGElement, any>(':scope > g > *')
      .filter(function () {
        return !(keep && (this as Element).contains(keep));
      })
      .transition()
      .duration(300)
      .style('opacity', 0);
    if (grow) {
      grow.transition().duration(300).ease(easeCubicOut).attr('r', newR).style('stroke-width', '6px').style('fill', 'var(--bg)').style('stroke', 'var(--ink)');
    }
    await Promise.all([endOf(fadeT), sleep(300)]);
    if (my !== this.token) return;

    // ---- 4. draw: the new hub's lines draw out of B
    old.g.remove();
    const net = this.renderNet(hub, layout, wx, wy);
    this.net = net;
    this.updateExtent();
    // ---- 5. settle: fit the new network while it draws
    this.svg.transition().duration(1100).ease(easeCubicInOut).call(this.zoomB.transform as any, this.fitTransform(true));
    await this.animateDraw(net, { intro: false });
    if (my !== this.token) return;
    this.running = false;
    this.applySelection(sel, false);
    if (focusAfter) this.focusHub();
    this.settled(hub.key);
  }

  private settled(key: string) {
    if (this.pendingFit && !this.userMoved) this.fit(true, true);
    this.pendingFit = false;
    this.cb.onSettled?.(key);
  }

  /** Stop whatever is animating and snap the current network to its final state. */
  skip() {
    this.token++;
    this.finishRunning();
    this.svg.call(this.zoomB.transform, this.fitTransform(true));
    if (this.net) this.settled(this.net.hub.key);
  }

  fit(animate = true, readable = false) {
    if (!this.net) return;
    const tr = this.fitTransform(readable);
    if (animate && !reducedMotion()) this.svg.transition().duration(600).ease(easeCubicInOut).call(this.zoomB.transform as any, tr);
    else this.svg.call(this.zoomB.transform, tr);
    this.userMoved = false;
  }

  zoomBy(f: number) {
    const c: [number, number] = [this.insets.left + (this.W - this.insets.left - this.insets.right) / 2, this.insets.top + (this.H - this.insets.top - this.insets.bottom) / 2];
    this.svg.transition().duration(dur(250)).call(this.zoomB.scaleBy as any, f, c);
  }

  /** Re-centre the selected station (e.g. after the details card changed the free area). */
  refreshSelection() {
    if (!this.running && this.selected) this.applySelection(this.selected, true);
  }

  focusHub() {
    (this.net?.g.select('.hub').node() as SVGGElement | null)?.focus({ preventScroll: true });
  }

  focusStation(refId: string) {
    const n = this.net?.g.selectAll<SVGGElement, LStation>('.lines-layer .station').filter((d) => d.refId === refId).node();
    n?.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------------ rendering
  private renderNet(hub: HubData, L: Layout, ox: number, oy: number): Net {
    const g = this.root.append('g').attr('class', `net kind-${hub.kind}`).attr('transform', `translate(${ox},${oy})`) as Sel<SVGGElement>;
    const net: Net = { g, hub, layout: L, ox, oy, complexOpen: !!L.complex, byLine: L.lines.map((l) => l.stations) };

    // complex (faculty station complex) — under the hub
    if (L.complex) {
      const cg = g.append('g').attr('class', 'complex');
      cg.selectAll('path.complex-link')
        .data(L.complex.connectors)
        .join('path')
        .attr('class', 'complex-link')
        .attr('d', (d) => d);
      cg.append('text')
        .attr('class', 'complex-title')
        .attr('x', L.complex.titleX + 8)
        .attr('y', L.complex.titleY)
        .attr('text-anchor', 'end')
        .text(t('facultiesTitle'));
      const cs = cg
        .selectAll('g.station')
        .data(L.complex.stations, (d: any) => d.key)
        .join('g')
        .attr('class', (d) => `station kind-unit${d.refId === '*' ? ' all' : ''}`)
        .attr('transform', (d) => `translate(${d.x},${d.y})`);
      this.stationContents(cs, 'left');
      this.wireStations(net, cs);
      this.updateComplexCurrent(net);
    }

    // stub back to Split (country hub)
    if (L.stub) {
      const sg = g
        .append('g')
        .attr('class', 'stub')
        .attr('tabindex', 0)
        .attr('role', 'button')
        .attr('aria-label', hub.stub?.aria ?? t('backToSplit'));
      sg.append('path').attr('class', 'stub-hit').attr('d', L.stub.d);
      sg.append('path').attr('class', 'stub-line').attr('d', L.stub.d);
      sg.append('circle').attr('class', 'stub-end').attr('cx', L.stub.end[0]).attr('cy', 0).attr('r', 8);
      sg.append('text')
        .attr('class', 'stub-label')
        .attr('x', L.stub.end[0])
        .attr('y', 28)
        .attr('text-anchor', 'middle')
        .text(`← ${hub.stub?.label ?? ''}`);
      sg.on('click', (e: MouseEvent) => {
        e.stopPropagation();
        this.cb.onStub();
      }).on('keydown', (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.cb.onStub();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.focusHub();
        } else if (e.key === 'Escape' || e.key === 'Backspace') {
          e.preventDefault();
          this.cb.onBack();
        }
      });
    }

    const lg = g.append('g').attr('class', 'lines-layer');
    lg.append('g').attr('class', 'l-lines');
    lg.append('g').attr('class', 'l-ix');
    lg.append('g').attr('class', 'l-names');
    lg.append('g').attr('class', 'l-stations');
    this.joinNetwork(net, false);

    // hub ring on top
    const hg = g
      .append('g')
      .attr('class', 'hub')
      .attr('tabindex', 0)
      .attr('role', 'button')
      .attr('aria-label', hub.hubAria);
    const hp = hg.append('g').attr('class', 'pop');
    hp.append('circle').attr('class', 'hub-hit').attr('r', L.hubR + 10);
    hp.append('circle').attr('class', 'focus-ring').attr('r', L.hubR + 7);
    hp.append('circle')
      .attr('class', `hub-ring${hub.kind === 'country' && hub.hubEu === false ? ' non-eu' : ''}`)
      .attr('r', L.hubR);
    hg.append('g').attr('class', 'hub-labels');
    this.renderHubLabels(net);
    hg.on('click', (e: MouseEvent) => {
      e.stopPropagation();
      if (this.introRunning) return;
      if (net.hub.kind !== 'country' && net.hub.selectedUnit) this.cb.onClearFilter?.();
    }).on('keydown', (e: KeyboardEvent) => this.hubKey(net, e));

    return net;
  }

  /** Keyed joins for lines, names and stations. animate=true morphs the existing network in place. */
  private joinNetwork(net: Net, animate: boolean): Promise<unknown> {
    const L = net.layout;
    const D = animate ? 480 : 0;
    const lg = net.g.select('.lines-layer');
    const ts: any[] = []; // every transition started here, so callers can wait for the real end
    const keep = <T>(t: T): T => {
      ts.push(t);
      return t;
    };
    const tr = (sel: any): any => (animate ? keep(sel.transition().duration(D).ease(easeCubicInOut)) : sel);

    lg.select('.l-lines')
      .selectAll<SVGGElement, LLine>('g.line-g')
      .data(L.lines, (d) => d.id)
      .join(
        (enter) => {
          const e = enter.append('g').attr('class', 'line-g');
          e.append('path').attr('class', 'line-hit').attr('d', (d) => d.d);
          const p = e
            .append('path')
            .attr('class', 'line')
            .attr('d', (d) => d.d)
            .property('__pts', (d) => d.pts)
            .style('stroke', (d) => d.color);
          e.on('mouseenter', (_ev, d) => this.highlight(net, d.id)).on('mouseleave', () => this.highlight(net, null));
          if (animate)
            p.each(function () {
              const len = this.getTotalLength();
              select(this)
                .attr('stroke-dasharray', `${len} ${len}`)
                .attr('stroke-dashoffset', len)
                .transition()
                .delay(D * 0.4)
                .duration(520)
                .ease(easeQuadOut)
                .attr('stroke-dashoffset', 0)
                .on('end', function () {
                  select(this).attr('stroke-dasharray', null).attr('stroke-dashoffset', null);
                });
            });
          return e;
        },
        (update) => {
          update.select('path.line-hit').attr('d', (d) => d.d);
          const line = update.select<SVGPathElement>('path.line');
          if (animate)
            keep(
              line
                .transition()
                .duration(D)
                .ease(easeCubicInOut)
                .attrTween('d', function (d: LLine) {
                  // interpolate the 4 corner points, rebuild a valid rounded path every frame
                  const el = this as SVGPathElement & { __pts?: [number, number][] };
                  const from = el.__pts ?? d.pts;
                  const to = d.pts;
                  return (tt: number) => {
                    const p = from.map((a, i) => [a[0] + (to[i][0] - a[0]) * tt, a[1] + (to[i][1] - a[1]) * tt] as [number, number]);
                    el.__pts = p;
                    return roundedPath(p, GEO.cornerR);
                  };
                }),
            );
          else line.attr('d', (d) => d.d).property('__pts', (d) => d.pts);
          return update;
        },
        (exit) => {
          if (animate) keep(exit.transition().duration(220).style('opacity', 0).remove());
          else exit.remove();
        },
      )
      .classed('empty', (d) => d.empty);

    lg.select('.l-ix')
      .selectAll<SVGLineElement, Layout['interchanges'][number]>('line.interchange')
      .data(L.interchanges, (d) => d.key)
      .join('line')
      .attr('class', 'interchange')
      .attr('x1', (d) => d.x)
      .attr('x2', (d) => d.x)
      .attr('y1', (d) => d.y1)
      .attr('y2', (d) => d.y2);

    lg.select('.l-names')
      .selectAll<SVGTextElement, LLine>('text.line-name')
      .data(L.lines, (d) => d.id)
      .join(
        (enter) => {
          const e = enter
            .append('text')
            .attr('class', 'line-name')
            .attr('text-anchor', 'end')
            .attr('x', (d) => d.end)
            .attr('y', (d) => d.rowY + 25)
            .text((d) => d.name);
          if (animate) keep(e.style('opacity', 0).transition().delay(D).duration(250).style('opacity', 1));
          return e;
        },
        (update) => {
          tr(update)
            .attr('x', (d: LLine) => d.end)
            .attr('y', (d: LLine) => d.rowY + 25);
          return update.text((d) => d.name);
        },
        (exit) => {
          if (animate) keep(exit.transition().duration(200).style('opacity', 0).remove());
          else exit.remove();
        },
      )
      .classed('empty', (d) => d.empty);

    const all = L.lines.flatMap((l) => l.stations);
    lg.select('.l-stations')
      .selectAll<SVGGElement, LStation>('g.station')
      .data(all, (d) => d.key)
      .join(
        (enter) => {
          const e = enter.append('g').attr('transform', (d) => `translate(${d.x},${d.y})`);
          this.stationContents(e, 'rotated');
          this.wireStations(net, e);
          if (animate) keep(e.select('.pop').attr('transform', 'scale(0)').transition().delay(D * 0.5).duration(300).ease(easeBackOut).attr('transform', 'scale(1)'));
          return e;
        },
        (update) => {
          tr(update).attr('transform', (d: LStation) => `translate(${d.x},${d.y})`);
          const hov = update.select('.pop').select('.hov');
          hov.select('.hit').attr('r', (d: LStation) => Math.max(d.r + 7, 15));
          hov.select('.focus-ring').attr('r', (d: LStation) => d.r + 5);
          // interchange status can change with the year / filter
          hov.selectAll('.ix-ring').remove();
          hov.filter((d: LStation) => !!d.ix)
            .insert('circle', '.dot')
            .attr('class', 'ix-ring')
            .attr('r', (d: LStation) => d.r + 2.5);
          hov.select('.dot')
            .attr('class', (d: LStation) => `dot${d.eu ? '' : ' non-eu'}`)
            .style('stroke', (d: LStation) => d.color);
          tr(hov.select('.dot')).attr('r', (d: LStation) => d.r);
          const lab = update.select('.pop').select('.label');
          tr(lab).attr('transform', (d: LStation) => `translate(${d.r * 0.3},${-d.r - 6}) rotate(${LABEL_ROT})`);
          lab.select('.nm').text((d: LStation) => d.label);
          const ct = lab.select<SVGTSpanElement>('.ct');
          if (animate)
            ct.transition()
              .duration(D)
              .tween('text', function (d: any) {
                const i = interpolateNumber(Number(this.textContent) || 0, d.count);
                return (tt: number) => {
                  this.textContent = String(Math.round(i(tt)));
                };
              });
          else ct.text((d: LStation) => String(d.count));
          update.attr('aria-label', (d) => d.aria).attr('data-line', (d) => d.lineId);
          return update;
        },
        (exit) => {
          if (animate) keep(exit.attr('tabindex', null).transition().duration(220).style('opacity', 0).remove());
          else exit.remove();
        },
      )
      .attr('class', (d) => `station kind-${d.kind}${d.ix ? ' ix' : ''}`);
    return Promise.all(ts.map(endOf));
  }

  private renderHubLabels(net: Net) {
    const hub = net.hub;
    const L = net.layout;
    const hg = net.g.select('.hub').attr('aria-label', hub.hubAria);
    const lbl = hg.select('.hub-labels');
    lbl.selectAll('*').remove();
    lbl.append('text').attr('class', 'hub-label').attr('y', L.hubR + 24).attr('text-anchor', 'middle').text(hub.hubLabel);
    if (hub.hubSub) {
      const filtered = hub.kind === 'unit';
      lbl.append('text')
        .attr('class', `hub-sub${filtered ? ' filter' : ''}`)
        .attr('y', L.hubR + 42)
        .attr('text-anchor', 'middle')
        .text(filtered ? `${hub.hubSub} ×` : hub.hubSub);
    }
  }

  private updateComplexCurrent(net: Net) {
    const cur = net.hub.selectedUnit ?? '*';
    // rebind the faculty list (its counts depend on the year on the godine page)
    const fresh = new Map((net.layout.complex?.stations ?? []).map((d) => [d.key, d]));
    const rows = net.g.selectAll<SVGGElement, LStation>('.complex .station');
    rows.each(function (d) {
      const nd = fresh.get(d.key);
      if (nd) select(this).datum(nd);
    });
    rows.attr('aria-label', (d) => d.aria);
    rows.select('.pop').select('.hov').select('.dot').attr('r', (d) => d.r);
    rows.select('.pop').select('.label').select('.ct').text((d) => String(d.count));
    net.g
      .selectAll<SVGGElement, LStation>('.complex .station')
      .classed('current', (d) => d.refId === cur)
      .attr('aria-pressed', (d) => String(d.refId === cur));
  }

  /**
   * Faculty filter change on the Split hub. The geometry is the full network's (lines and country slots
   * never move), so the camera stays put; the lines simply redraw out of Split with the filtered stations.
   */
  private async morph(net: Net, hub: HubData, L: Layout, sel: string | null, my: number) {
    const animate = !reducedMotion();
    net.g.classed('dim', false).selectAll('.hl').classed('hl', false);
    net.hub = hub;
    net.layout = L;
    net.byLine = L.lines.map((l) => l.stations);
    net.g.classed('kind-home', hub.kind === 'home').classed('kind-unit', hub.kind === 'unit');
    this.renderHubLabels(net);
    this.updateComplexCurrent(net);
    net.g.select('.hub-ring').attr('r', L.hubR);
    if (animate) {
      this.running = this.morphing = true;
      const lg = net.g.select<SVGGElement>('.lines-layer');
      await endOf(lg.transition().duration(160).style('opacity', 0));
      if (my !== this.token) return;
      this.joinNetwork(net, false);
      lg.style('opacity', null);
      await this.animateDraw(net, { intro: false, linesOnly: true });
      if (my !== this.token) return;
      this.running = this.morphing = false;
    } else {
      this.joinNetwork(net, false);
    }
    this.updateExtent();
    this.applySelection(sel, animate && !!sel);
    this.settled(hub.key);
  }

  private stationContents(sel: Sel, labelMode: 'rotated' | 'left') {
    const pop = sel.append('g').attr('class', 'pop');
    const hov = pop.append('g').attr('class', 'hov');
    hov.append('circle').attr('class', 'hit').attr('r', (d: LStation) => Math.max(d.r + 7, labelMode === 'left' ? 10 : 15));
    hov.append('circle').attr('class', 'focus-ring').attr('r', (d: LStation) => d.r + 5);
    hov.filter((d: LStation) => !!d.ix).append('circle').attr('class', 'ix-ring').attr('r', (d: LStation) => d.r + 2.5);
    hov.append('circle')
      .attr('class', (d: LStation) => `dot${d.eu ? '' : ' non-eu'}`)
      .attr('r', (d: LStation) => d.r)
      .style('stroke', (d: LStation) => (labelMode === 'left' ? null : d.color));
    const label = pop
      .append('text')
      .attr('class', 'label')
      .attr('transform', (d: LStation) =>
        labelMode === 'rotated' ? `translate(${d.r * 0.3},${-d.r - 6}) rotate(${LABEL_ROT})` : `translate(${-d.r - 7},4)`,
      )
      .attr('text-anchor', labelMode === 'rotated' ? 'start' : 'end');
    label.append('tspan').attr('class', 'nm').text((d: LStation) => d.label);
    label
      .append('tspan')
      .attr('class', 'ct')
      .attr('dx', 4)
      .text((d: LStation) => String(d.count));
    sel.attr('tabindex', 0)
      .attr('role', 'button')
      .attr('aria-label', (d: LStation) => d.aria)
      .attr('data-line', (d: LStation) => d.lineId);
  }

  private wireStations(net: Net, sel: Sel) {
    sel.on('click', (e: MouseEvent, d: LStation) => {
      e.stopPropagation();
      if (this.introRunning) this.skip();
      this.cb.onStation(d);
    })
      .on('mouseenter', (_e: MouseEvent, d: LStation) => {
        if (d.lineId !== 'complex') this.highlight(net, d.lineId, d);
      })
      .on('mouseleave', () => this.highlight(net, null))
      .on('focus', (_e: FocusEvent, d: LStation) => {
        this.ensureVisible(net, d);
        this.showConnector(net, d.ix ? d.refId : null, 'focus');
      })
      .on('blur', () => this.showConnector(net, null, 'focus'))
      .on('keydown', (e: KeyboardEvent, d: LStation) => this.stationKey(net, d, e));
  }

  private highlight(net: Net, lineId: string | null, st?: LStation) {
    if (this.running || net !== this.net) return;
    const on = lineId !== null || !!st;
    net.g.classed('dim', on);
    net.g.selectAll<SVGElement, any>('.line-g, .line-name').classed('hl', (d: any) => d.id === lineId);
    net.g.selectAll<SVGGElement, LStation>('.station').classed('hl', (d) => d.lineId === lineId || (!!st && (d.key === st.key || (!!st.ix && d.refId === st.refId))));
    this.showConnector(net, st?.ix ? st.refId : null, 'hover');
  }

  /** Interchange connectors are hidden by default; shown for the hovered / focused / selected university. */
  private showConnector(net: Net, refId: string | null, why: 'hover' | 'focus' | 'sel') {
    net.g.selectAll<SVGLineElement, { key: string }>('.interchange').classed(why, (d) => d.key === refId);
  }

  private setComplex(net: Net, open: boolean, animate: boolean) {
    if (!net.layout.complex) return;
    net.complexOpen = open;
    net.g.select('.complex').attr('display', open ? null : 'none');
    if (open && animate && !reducedMotion()) this.animateComplex(net, 0);
  }

  private animateComplex(net: Net, delay: number) {
    const cg = net.g.select('.complex');
    cg.selectAll<SVGPathElement, any>('.complex-link').each(function (_, i) {
      const len = this.getTotalLength();
      select(this)
        .attr('stroke-dasharray', `${len} ${len}`)
        .attr('stroke-dashoffset', len)
        .transition()
        .delay(delay + i * 18)
        .duration(260)
        .attr('stroke-dashoffset', 0)
        .on('end', function () {
          select(this).attr('stroke-dasharray', null);
        });
    });
    cg.selectAll<SVGGElement, LStation>('.station .pop')
      .attr('transform', 'scale(0)')
      .transition()
      .delay((_d, i) => delay + 120 + i * 18)
      .duration(220)
      .ease(easeBackOut)
      .attr('transform', 'scale(1)');
    cg.select('.complex-title').style('opacity', 0).transition().delay(delay + 200).duration(250).style('opacity', 1);
  }

  // ------------------------------------------------------------------ animations
  private async animateDraw(net: Net, o: { intro: boolean; linesOnly?: boolean }) {
    const lineDur = o.intro ? 1300 : o.linesOnly ? 700 : 850;
    const stagger = o.intro ? 150 : o.linesOnly ? 70 : 90;
    const start = o.intro ? 450 : 0;
    const g = net.g;
    const lineLen = new Map<string, number>();
    let maxEnd = 0;

    if (!o.linesOnly && !g.select('.complex').empty()) this.animateComplex(net, o.intro ? 250 : 0);
    if (o.linesOnly) {
      // hub, faculty list and stub stay as they are
    } else if (o.intro) {
      g.select('.hub .pop').attr('transform', 'scale(0)').transition().duration(450).ease(easeBackOut).attr('transform', 'scale(1)');
      g.select('.hub-labels').style('opacity', 0).transition().delay(300).duration(300).style('opacity', 1);
    } else {
      g.select('.hub-labels').style('opacity', 0).transition().duration(300).style('opacity', 1);
    }

    if (!o.linesOnly) g.selectAll<SVGPathElement, any>('.stub-line').each(function () {
      const len = this.getTotalLength();
      select(this)
        .attr('stroke-dasharray', `${len} ${len}`)
        .attr('stroke-dashoffset', -len)
        .transition()
        .duration(400)
        .attr('stroke-dashoffset', 0)
        .on('end', function () {
          select(this).attr('stroke-dasharray', null);
        });
    });
    g.selectAll('.stub-end, .stub-label').style('opacity', 0).transition().delay(350).duration(250).style('opacity', 1);

    g.selectAll<SVGPathElement, any>('path.line').each(function (d: any) {
      const len = this.getTotalLength();
      lineLen.set(d.id, len);
      const delay = start + d.index * stagger;
      maxEnd = Math.max(maxEnd, delay + lineDur);
      select(this)
        .attr('stroke-dasharray', `${len} ${len}`)
        .attr('stroke-dashoffset', len)
        .transition()
        .delay(delay)
        .duration(lineDur)
        .ease(easeQuadOut)
        .attr('stroke-dashoffset', 0)
        .on('end', function () {
          select(this).attr('stroke-dasharray', null).attr('stroke-dashoffset', null);
        });
    });

    // stations pop when the drawing head passes them (inverse of easeQuadOut: t = 1 - sqrt(1 - f))
    const stDelay = (d: LStation) => {
      const len = lineLen.get(d.lineId) ?? 1;
      const f = Math.min(1, d.along / len);
      return start + d.lineIndex * stagger + lineDur * (1 - Math.sqrt(1 - f));
    };
    const st = g.selectAll<SVGGElement, LStation>('.lines-layer .station');
    st.select('.pop')
      .attr('transform', 'scale(0)')
      .transition()
      .delay(stDelay)
      .duration(320)
      .ease(easeBackOut)
      .attr('transform', 'scale(1)');
    st.select('.label').style('opacity', 0).transition().delay((d) => stDelay(d) + 60).duration(300).style('opacity', 1);
    st.select<SVGTSpanElement>('.ct')
      .text('0')
      .transition()
      .delay(stDelay)
      .duration(450)
      .tween('text', function (d) {
        const i = interpolateNumber(0, d.count);
        return (tt: number) => {
          this.textContent = String(Math.round(i(tt)));
        };
      });
    g.selectAll<SVGTextElement, any>('.line-name')
      .style('opacity', 0)
      .transition()
      .delay((d: any) => start + d.index * stagger + lineDur - 150)
      .duration(350)
      .style('opacity', (d: any) => (d.empty ? 0.4 : 1))
      .on('end', function () {
        select(this).style('opacity', null); // hand back to CSS (empty regions stay faint)
      });
    g.selectAll('.interchange').style('opacity', 0).transition().delay(maxEnd - 200).duration(300).style('opacity', null);

    await sleep(maxEnd + 380);
  }

  private runTrain(net: Net, a: Anchor, ms: number): Promise<void> {
    if (!ms) return Promise.resolve();
    let pathEl: SVGPathElement | null = null;
    let from = 0;
    let to = 0;
    if (a.type === 'station') {
      pathEl = net.g.selectAll<SVGPathElement, any>('path.line').filter((d: any) => d.id === a.st.lineId).node();
      to = a.st.along;
    } else if (a.type === 'complex') {
      pathEl = net.g.selectAll<SVGPathElement, any>('.complex-link').filter((_d, i) => i === a.idx).node();
      to = pathEl ? pathEl.getTotalLength() : 0;
    } else if (a.type === 'stub') {
      pathEl = net.g.select<SVGPathElement>('.stub-line').node();
      to = pathEl ? pathEl.getTotalLength() : 0;
    }
    if (!pathEl) return Promise.resolve();
    const p = pathEl;
    const dot = net.g.append('circle').attr('class', 'train').attr('r', 5.5);
    const tr = dot
      .transition()
      .duration(ms)
      .ease(easeCubicInOut)
      .attrTween('transform', () => (tt: number) => {
        const pt = p.getPointAtLength(from + (to - from) * tt);
        return `translate(${pt.x},${pt.y})`;
      });
    return endOf(tr).then(() => {
      dot.remove();
    });
  }

  private findAnchor(old: Net, hub: HubData): Anchor {
    const L = old.layout;
    if (hub.kind === 'country') {
      const code = hub.baseKey.split(':')[1].split('|')[0];
      const st = L.lines.flatMap((l) => l.stations).find((s) => s.kind === 'country' && s.refId === code);
      if (st) return { type: 'station', st, x: st.x, y: st.y };
    }
    if (hub.kind === 'unit' && L.complex) {
      const idx = L.complex.stations.findIndex((s) => s.refId === hub.selectedUnit);
      if (idx >= 0) {
        const st = L.complex.stations[idx];
        return { type: 'complex', st, x: st.x, y: st.y, idx };
      }
    }
    if (old.hub.kind === 'country' && L.stub && hub.kind !== 'country') return { type: 'stub', x: L.stub.end[0], y: 0 };
    return { type: 'hub', x: 0, y: 0 };
  }

  /** Marks the element that becomes the new hub; returns it (kept visible) and the circle that grows. */
  private markAnchor(net: Net, a: Anchor): { keep: Element | null; grow: Sel<SVGCircleElement> | null } {
    if (a.type === 'station' || a.type === 'complex') {
      const s = net.g.selectAll<SVGGElement, LStation>('.station').filter((d) => d.key === a.st.key);
      s.classed('anchor', true).raise();
      s.select('.label').transition().duration(150).style('opacity', 0);
      s.selectAll(':scope > .pop > .hov > :not(.dot)').style('opacity', 0);
      return { keep: s.node(), grow: s.select<SVGCircleElement>('.dot') };
    }
    if (a.type === 'stub') {
      const end = net.g.select<SVGCircleElement>('.stub-end').classed('anchor', true);
      return { keep: end.node(), grow: end };
    }
    const ring = net.g.select<SVGCircleElement>('.hub-ring').classed('anchor', true);
    return { keep: ring.node(), grow: ring };
  }

  private finishRunning() {
    this.svg.interrupt();
    this.root.selectAll('*').interrupt();
    this.root.selectAll('.net.leaving').remove();
    this.root.selectAll('.train').remove();
    if (this.morphing && this.net) this.joinNetwork(this.net, false);
    this.morphing = false;
    this.running = false;
    this.introRunning = false;
    const net = this.net;
    if (!net) return;
    const g = net.g;
    g.classed('dim', false).classed('travel', false).classed('leaving', false).style('opacity', null);
    g.selectAll('.hl').classed('hl', false);
    g.selectAll('.anchor').classed('anchor', false);
    g.selectAll('*').style('opacity', null);
    g.selectAll('.pop').attr('transform', null);
    g.selectAll('path').attr('stroke-dasharray', null).attr('stroke-dashoffset', null);
    g.selectAll<SVGCircleElement, LStation>('.station .dot')
      .attr('r', (d) => d.r)
      .style('stroke-width', null)
      .style('fill', null)
      .style('stroke', (d) => (d.lineId === 'complex' ? null : d.color));
    g.select('.stub-end').attr('r', 8).style('stroke-width', null).style('fill', null).style('stroke', null);
    g.select('.hub-ring').attr('r', net.layout.hubR).style('stroke-width', null).style('fill', null).style('stroke', null);
    g.selectAll<SVGTSpanElement, LStation>('.ct').text((d) => String(d.count));
  }

  // ------------------------------------------------------------------ selection & camera
  private applySelection(uni: string | null, animate: boolean) {
    this.selected = uni;
    const net = this.net;
    if (!net) return;
    const all = net.g.selectAll<SVGGElement, LStation>('.lines-layer .station');
    this.showConnector(net, uni, 'sel');
    all.classed('selected', (d) => !!uni && d.refId === uni).attr('aria-pressed', (d) => (d.kind === 'uni' ? String(!!uni && d.refId === uni) : null));
    if (!uni) return;
    const first = all.filter((d) => d.refId === uni).data()[0];
    if (!first) return;
    const cur = this.currentTransform();
    const k = Math.max(cur.k, Math.min(1, this.fitTransform(false).k * 1.6));
    const tr = this.centerTransform(net.ox + first.x, net.oy + first.y, k);
    if (animate && !reducedMotion()) this.svg.transition().duration(650).ease(easeCubicInOut).call(this.zoomB.transform as any, tr);
    else this.svg.call(this.zoomB.transform, tr);
  }

  private ensureVisible(net: Net, d: LStation) {
    if (this.running) return;
    const tr = this.currentTransform();
    const x = tr.applyX(net.ox + d.x);
    const y = tr.applyY(net.oy + d.y);
    const m = 48;
    const i = this.insets;
    if (x < i.left + m || x > this.W - i.right - m || y < i.top + m || y > this.H - i.bottom - m) {
      this.svg.transition().duration(dur(300)).call(this.zoomB.transform as any, this.centerTransform(net.ox + d.x, net.oy + d.y, tr.k));
    }
  }

  private currentTransform(): ZoomTransform {
    return (this.svg.node() as any).__zoom ?? zoomIdentity;
  }

  private centerTransform(x: number, y: number, k: number): ZoomTransform {
    const i = this.insets;
    const cx = i.left + (this.W - i.left - i.right) / 2;
    const cy = i.top + (this.H - i.top - i.bottom) / 2;
    return zoomIdentity.translate(cx - k * x, cy - k * y).scale(k);
  }

  private worldBounds() {
    const net = this.net!;
    const b = (net.g.node() as SVGGElement).getBBox();
    return { x: b.x + net.ox, y: b.y + net.oy, width: b.width, height: b.height };
  }

  /** readable = on narrow screens don't shrink below a legible scale; pin the hub to the left instead. */
  private fitTransform(readable: boolean): ZoomTransform {
    const net = this.net;
    if (!net) return zoomIdentity;
    const b = this.worldBounds();
    const i = this.insets;
    const pad = this.W < 640 ? 12 : 28;
    const aw = Math.max(50, this.W - i.left - i.right - 2 * pad);
    const ah = Math.max(50, this.H - i.top - i.bottom - 2 * pad);
    let k = Math.min(aw / b.width, ah / b.height, 1.2);
    const minReadable = this.W < 640 ? 0.62 : 0.45;
    if (readable && k < minReadable) {
      k = minReadable;
      const tx = i.left + pad - k * b.x;
      const fitsV = k * b.height <= ah;
      const ty = fitsV ? i.top + pad + (ah - k * b.height) / 2 - k * b.y : i.top + pad + ah / 2 - k * net.oy;
      return zoomIdentity.translate(tx, ty).scale(k);
    }
    const tx = i.left + pad + (aw - k * b.width) / 2 - k * b.x;
    const ty = i.top + pad + (ah - k * b.height) / 2 - k * b.y;
    return zoomIdentity.translate(tx, ty).scale(k);
  }

  private updateExtent() {
    if (!this.net) return;
    const b = this.worldBounds();
    const p = 500;
    this.zoomB.translateExtent([
      [b.x - p, b.y - p],
      [b.x + b.width + p, b.y + b.height + p],
    ]);
  }

  // ------------------------------------------------------------------ keyboard (README §7)
  private stationKey(net: Net, d: LStation, e: KeyboardEvent) {
    const focus = (s?: LStation) => {
      if (!s) return;
      const n = net.g.selectAll<SVGGElement, LStation>('.station').filter((x) => x.key === s.key).node();
      n?.focus({ preventScroll: true });
    };
    const isComplex = d.lineId === 'complex';
    const list = isComplex ? net.layout.complex!.stations : net.byLine[d.lineIndex];
    switch (e.key) {
      case 'Enter':
      case ' ':
        e.preventDefault();
        this.lastKeyboard = true;
        this.cb.onStation(d);
        break;
      case 'ArrowRight':
        e.preventDefault();
        if (isComplex) this.focusHub();
        else focus(list[d.index + 1]);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        if (isComplex) break;
        if (d.index === 0) this.focusHub();
        else focus(list[d.index - 1]);
        break;
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault();
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        if (isComplex) {
          focus(list[d.index + dir]);
          break;
        }
        const other = net.byLine[d.lineIndex + dir];
        if (other?.length) focus(other.reduce((best, s) => (Math.abs(s.x - d.x) < Math.abs(best.x - d.x) ? s : best), other[0]));
        break;
      }
      case 'Home':
        e.preventDefault();
        focus(list[0]);
        break;
      case 'End':
        e.preventDefault();
        focus(list[list.length - 1]);
        break;
      case 'Escape':
      case 'Backspace':
        e.preventDefault();
        this.cb.onBack();
        break;
    }
  }

  private hubKey(net: Net, e: KeyboardEvent) {
    switch (e.key) {
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (net.hub.kind !== 'country' && net.hub.selectedUnit) this.cb.onClearFilter?.();
        break;
      case 'ArrowRight': {
        e.preventDefault();
        const mid = net.byLine[Math.floor((net.byLine.length - 1) / 2)];
        const s = mid?.[0];
        if (s) (net.g.selectAll<SVGGElement, LStation>('.lines-layer .station').filter((x) => x.key === s.key).node() as SVGGElement | null)?.focus();
        break;
      }
      case 'ArrowLeft':
        e.preventDefault();
        if (net.layout.complex) (net.g.select('.complex .station.current').node() as SVGGElement | null)?.focus();
        else (net.g.select('.stub').node() as SVGGElement | null)?.focus();
        break;
      case 'Escape':
      case 'Backspace':
        e.preventDefault();
        this.cb.onBack();
        break;
    }
  }
}

export { NS };
