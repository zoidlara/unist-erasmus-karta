<script lang="ts">
  import { onMount } from 'svelte';
  import type { Topology } from 'topojson-specification';
  import dataUrl from '../data/erasmus-mock.json?url';
  import topoUrl from '../data/world.topo.json?url';
  import { buildModel, type Model, type Dataset } from './lib/data';
  import { ui, applyHash, stateToHash, requestFly, openCity } from './lib/state.svelte';
  import { t } from './lib/i18n';
  import MapView from './components/MapView.svelte';
  import Panel from './components/Panel.svelte';

  // Raw state: the data never changes after load, and deep proxies would break
  // object identity between arrays and Maps (indexOf/includes lookups).
  let model = $state.raw<Model | null>(null);
  let topo = $state.raw<Topology | null>(null);
  let error = $state(false);

  // ── responsive: right panel ≥ 768 px, bottom sheet below ────────────────
  let vw = $state(typeof innerWidth === 'number' ? innerWidth : 1200);
  let vh = $state(typeof innerHeight === 'number' ? innerHeight : 800);
  const mobile = $derived(vw < 768);
  const PEEK = 184;
  const sheetPx = $derived(ui.sheet === 'peek' ? PEEK : ui.sheet === 'half' ? Math.round(vh * 0.52) : vh - 64);
  let dragPx = $state<number | null>(null);
  const sheetH = $derived(dragPx ?? sheetPx);
  // The map keeps the peek/half sheet in mind when fitting; full sheet covers it anyway.
  const mapPadBottom = $derived(mobile ? Math.min(sheetPx, Math.round(vh * 0.52)) : 0);

  let drag: { y0: number; h0: number; moved: boolean } | null = null;
  function sheetDown(e: PointerEvent) {
    drag = { y0: e.clientY, h0: sheetPx, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function sheetMove(e: PointerEvent) {
    if (!drag) return;
    const dy = drag.y0 - e.clientY;
    if (Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) dragPx = Math.max(PEEK - 40, Math.min(vh - 40, drag.h0 + dy));
  }
  function sheetUp() {
    if (!drag) return;
    if (!drag.moved) ui.sheet = ui.sheet === 'peek' ? 'half' : ui.sheet === 'half' ? 'full' : 'peek';
    else if (dragPx !== null) {
      const snaps = { peek: PEEK, half: vh * 0.52, full: vh - 64 } as const;
      ui.sheet = (Object.entries(snaps).sort((a, b) => Math.abs(a[1] - dragPx!) - Math.abs(b[1] - dragPx!))[0][0]) as typeof ui.sheet;
    }
    drag = null;
    dragPx = null;
  }

  // ── data + hash ─────────────────────────────────────────────────────────
  onMount(() => {
    Promise.all([fetch(dataUrl).then((r) => r.json()), fetch(topoUrl).then((r) => r.json())])
      .then(([d, tp]: [Dataset, Topology]) => {
        const m = buildModel(d);
        applyHash(m, location.hash);
        topo = tp;
        model = m;
        if (ui.city) requestFly([ui.city]);
      })
      .catch((e) => { console.error(e); error = true; });

    const onPop = () => {
      if (!model) return;
      if (applyHash(model, location.hash) && ui.city) requestFly([ui.city]);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && ui.city && !(e.target instanceof HTMLInputElement)) openCity(null);
    };
    addEventListener('popstate', onPop);
    addEventListener('keydown', onKey);
    return () => { removeEventListener('popstate', onPop); removeEventListener('keydown', onKey); };
  });

  // State → URL (a new history entry per change, so Back steps through views).
  $effect(() => {
    if (!model) return;
    const h = stateToHash(model);
    if (h !== location.hash) history.pushState(null, '', h || location.pathname + location.search);
  });
</script>

<svelte:window bind:innerWidth={vw} bind:innerHeight={vh} />

<div class="app" class:mobile>
  <main class="map-area">
    {#if model && topo}
      <MapView {model} {topo} padBottom={mapPadBottom} />
    {:else}
      <div class="status">{error ? t('loadError') : t('loading')}</div>
    {/if}
  </main>

  <aside
    class="panel"
    class:sheet={mobile}
    class:dragging={dragPx !== null}
    style={mobile ? `height:${sheetH}px` : ''}
    aria-label={t('unitsHeading')}
  >
    {#if mobile}
      <div
        class="handle"
        role="button"
        tabindex="0"
        aria-label={t('dragHandle')}
        onpointerdown={sheetDown}
        onpointermove={sheetMove}
        onpointerup={sheetUp}
        onpointercancel={sheetUp}
        onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ui.sheet = ui.sheet === 'full' ? 'peek' : ui.sheet === 'peek' ? 'half' : 'full'; } }}
      ><span></span></div>
    {/if}
    <div class="panel-scroll">
      {#if model}<Panel {model} />{/if}
    </div>
  </aside>
</div>

<style>
  .app { display: grid; grid-template-columns: 1fr minmax(340px, 380px); height: 100dvh; width: 100vw; overflow: hidden; }
  .map-area { position: relative; min-width: 0; min-height: 0; }
  .status { display: grid; place-items: center; height: 100%; color: var(--ink-soft); font-weight: 600; }
  .panel { position: relative; background: var(--paper); border-left: 1px solid var(--line); min-height: 0; display: flex; flex-direction: column; }
  .panel-scroll { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }

  .app.mobile { grid-template-columns: 1fr; }
  .panel.sheet {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; border-left: 0; border-radius: 16px 16px 0 0;
    box-shadow: 0 -6px 24px rgba(20, 33, 61, 0.18); transition: height 0.28s cubic-bezier(0.2, 0.8, 0.2, 1);
    padding-bottom: env(safe-area-inset-bottom);
  }
  .panel.sheet.dragging { transition: none; }
  .handle { flex: none; height: 22px; display: grid; place-items: center; cursor: grab; touch-action: none; }
  .handle span { width: 42px; height: 5px; border-radius: 3px; background: rgba(20, 33, 61, 0.28); }
  .sheet :global(.panel-inner) { padding-top: 4px; }
  @media (prefers-reduced-motion: reduce) { .panel.sheet { transition: none; } }
</style>
