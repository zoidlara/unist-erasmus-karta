<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import dataUrl from '../data/erasmus-mock.json?url';
  import { loadModel, type Model, type Mode } from './lib/data';
  import { reducedMotion } from './lib/motion';
  import { parseHash, formatHash, type ViewState } from './lib/route';
  import { SubwayMap } from './lib/subway';
  import type { LStation } from './lib/layout';
  import { t, plural, nm } from './lib/i18n';
  import Header from './ui/Header.svelte';
  import Search from './ui/Search.svelte';
  import UniCard from './ui/UniCard.svelte';
  import Controls from './ui/Controls.svelte';
  import Legend from './ui/Legend.svelte';
  import YearBar from './ui/YearBar.svelte';

  // 'agreements' = index.html, 'years' = godine.html (mobilities per calendar year)
  let { mode = 'agreements' }: { mode?: Mode } = $props();
  const yearsMode = $derived(mode === 'years');
  let playing = $state(false);
  let playTimer: ReturnType<typeof setTimeout> | null = null;

  let model = $state<Model | null>(null);
  let error = $state<string | null>(null);
  let view = $state<ViewState>({});
  let narrow = $state(false);
  let announce = $state('');
  let introSkippable = $state(false);

  let mapEl: HTMLDivElement;
  let headerEl = $state<HTMLElement>();
  let footerEl = $state<HTMLElement>();
  let cardEl = $state<HTMLElement>();
  let map: SubwayMap | null = null;
  let firstShow = true;
  let cardOpenedHere = false;

  const hub = $derived(model ? model.hubData(view) : null);
  const uni = $derived(model && view.uni ? model.inst.get(view.uni) : undefined);
  const searchItems = $derived(model ? model.searchIndex() : []);
  const crumbs = $derived.by(() => {
    if (!model) return [];
    const year = view.year;
    const c: { label: string; state: ViewState }[] = [{ label: t('crumbHome'), state: { year } }];
    const unit = model.unitFromSlug(view.unit);
    if (unit) c.push({ label: unit.short ?? nm(unit.name), state: { unit: view.unit, year } });
    if (view.country) c.push({ label: model.countryLabel(view.country), state: { unit: view.unit, country: view.country, year } });
    return c;
  });

  async function load() {
    error = null;
    try {
      model = await loadModel(dataUrl, mode);
      readHash();
    } catch (e) {
      error = String(e);
    }
  }

  function readHash() {
    if (!model) return;
    const s = model.normalize(parseHash(location.hash));
    const h = formatHash(s);
    if (h !== (location.hash || '#')) history.replaceState(null, '', h === '#' ? location.pathname + location.search : h);
    view = s;
  }

  function navigate(s: ViewState, replace = false) {
    // the selected year sticks to every navigation unless the caller sets it explicitly
    if (yearsMode && !('year' in s)) s = { ...s, year: view.year };
    const h = formatHash(s);
    if (replace) {
      history.replaceState(null, '', h === '#' ? location.pathname + location.search : h);
      readHash();
    } else if (h !== (location.hash || '#')) {
      location.hash = h;
    }
  }

  function parentState(): ViewState | null {
    if (view.uni) return { unit: view.unit, country: view.country };
    if (view.country) return { unit: view.unit };
    if (view.unit) return {};
    return null;
  }

  function goBack() {
    if (view.uni) return closeCard();
    const p = parentState();
    if (p) navigate(p);
  }

  function closeCard() {
    const id = view.uni;
    if (cardOpenedHere && history.length > 1) {
      cardOpenedHere = false;
      history.back();
    } else {
      navigate({ unit: view.unit, country: view.country }, true);
    }
    if (id) setTimeout(() => map?.focusStation(id), 60);
  }

  function onStation(s: LStation) {
    if (!model) return;
    if (s.kind === 'country') navigate({ unit: view.unit, country: s.refId });
    else if (s.kind === 'unit') {
      // the faculty list is a filter: picking the active one (or "Svi") clears it
      const slug = s.refId === '*' ? undefined : model.slugOf(s.refId);
      navigate(!slug || slug === view.unit ? {} : { unit: slug });
    } else {
      cardOpenedHere = true;
      navigate({ unit: view.unit, country: view.country, uni: s.refId });
    }
  }

  function onPick(item: { type: string; id: string }) {
    if (!model) return;
    const unit = model.unitFromSlug(view.unit);
    if (item.type === 'unit') navigate({ unit: model.slugOf(item.id) });
    else if (item.type === 'country') {
      const keep = unit && model.agreementsOf(unit.id).some((a) => model!.inst.get(a.b)?.country === item.id);
      navigate({ unit: keep ? view.unit : undefined, country: item.id });
    } else {
      const inst = model.inst.get(item.id)!;
      const keep = unit && model.byPartner.get(item.id)?.some((a) => a.a === unit.id);
      cardOpenedHere = true;
      navigate({ unit: keep ? view.unit : undefined, country: inst.country, uni: item.id });
    }
  }

  function updateInsets() {
    if (!map || !mapEl) return;
    const r = mapEl.getBoundingClientRect();
    const top = headerEl ? headerEl.getBoundingClientRect().bottom - r.top + 4 : 0;
    let bottom = footerEl ? r.bottom - footerEl.getBoundingClientRect().top + 4 : 0;
    let right = 0;
    if (cardEl && view.uni) {
      const c = cardEl.getBoundingClientRect();
      if (narrow) bottom = Math.max(bottom, r.bottom - c.top + 8);
      else right = r.right - c.left + 12;
    }
    map.setInsets({ top, right, bottom, left: 0 });
  }

  // drive the map from the URL state
  $effect(() => {
    const h = hub;
    const sel = view.uni ?? null;
    if (!h) return;
    untrack(() => {
      if (!map) return;
      updateInsets();
      const intro = firstShow;
      firstShow = false;
      introSkippable = intro;
      map.show(h, { intro, select: sel });
    });
  });

  onMount(() => {
    const mq = matchMedia('(max-width: 639px)');
    narrow = mq.matches;
    const onMq = () => (narrow = mq.matches);
    mq.addEventListener('change', onMq);
    map = new SubwayMap(mapEl, {
      onStation,
      onStub: () => navigate({ unit: view.unit }),
      onBack: goBack,
      onClearFilter: () => navigate({}),
      onSettled: () => {
        introSkippable = false;
        if (hub) announce = t('announceHub', { title: hub.title, lines: plural(hub.counts.lines, 'line'), stations: plural(hub.counts.stations, 'station') });
      },
    });
    const onHash = () => readHash();
    window.addEventListener('hashchange', onHash);
    const onResize = () => updateInsets();
    window.addEventListener('resize', onResize);
    load();
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('resize', onResize);
      mq.removeEventListener('change', onMq);
      stopPlay();
      map?.destroy();
    };
  });

  function setYear(y: number | undefined, replace = false) {
    navigate({ unit: view.unit, country: view.country, uni: view.uni, year: y }, replace);
  }
  function pickYear(y?: number) {
    stopPlay();
    setYear(y);
  }
  function stopPlay() {
    playing = false;
    if (playTimer) clearTimeout(playTimer);
    playTimer = null;
  }
  /** steps through the years like the video: 2021 → 2024, then stops on the last year */
  function togglePlay() {
    if (!model) return;
    if (playing) return stopPlay();
    const ys = model.years;
    let i = view.year ? ys.indexOf(view.year) + 1 : 0;
    if (i >= ys.length) i = 0;
    playing = true;
    let first = true;
    const step = () => {
      if (!playing) return;
      setYear(ys[i], !first); // one history entry for the whole run
      first = false;
      i++;
      if (i >= ys.length) {
        playing = false;
        return;
      }
      playTimer = setTimeout(step, reducedMotion() ? 1200 : 2300);
    };
    step();
  }

  function skipIntro() {
    map?.skip();
    introSkippable = false;
  }

  async function onCardMounted() {
    await tick();
    updateInsets();
    map?.refreshSelection();
  }
</script>

<div class="app" class:narrow>
  <div class="map" bind:this={mapEl}></div>

  {#if !model}
    <div class="status" role="status">
      {#if error}
        <div class="skeleton-ring broken" aria-hidden="true"></div>
        <p>{t('loadError')}</p>
        <button class="btn" onclick={load}>{t('retry')}</button>
      {:else}
        <div class="skeleton-ring" aria-hidden="true"></div>
        <p>{t('loading')}</p>
      {/if}
    </div>
  {/if}

  <header class="top" bind:this={headerEl}>
    <Header
      title={t('title')}
      subtitle={hub?.title ?? t('subHome')}
      source={yearsMode ? t('sourceLineYears', { period: model?.period() ?? '' }) : t('sourceLine')}
      demo={model?.data.meta.source === 'mock'}
      demoTitle={yearsMode ? t('demoBadgeTitleYears') : t('demoBadgeTitle')}
      altLink={yearsMode ? { href: './', label: 'Sporazumi' } : { href: './godine.html', label: 'Mobilnost po godinama' }}
      {crumbs}
      {narrow}
    >
      {#if yearsMode && model}
        <YearBar years={model.years} year={view.year} period={model.period()} {playing} onYear={pickYear} onPlay={togglePlay} />
      {/if}
    </Header>
    {#if model}
      <div class="search-slot">
        <Search items={searchItems} {onPick} {narrow} />
      </div>
    {/if}
  </header>

  {#if hub?.empty}
    <div class="empty" role="status">
      <p>{hub.empty}<br /><a href={formatHash({ unit: view.unit, year: view.year })}>← {hub.stub?.label ?? t('backToSplit')}</a></p>
    </div>
  {/if}

  {#if introSkippable}
    <button class="skip" onclick={skipIntro}>{t('skipIntro')}</button>
  {/if}

  {#if model && uni}
    <UniCard
      bind:el={cardEl}
      {model}
      {uni}
      unitId={model.unitFromSlug(view.unit)?.id}
      {narrow}
      onClose={closeCard}
      onMounted={onCardMounted}
      years={yearsMode ? model.years : undefined}
      year={view.year}
    />
  {/if}

  <Controls onZoomIn={() => map?.zoomBy(1.4)} onZoomOut={() => map?.zoomBy(1 / 1.4)} onFit={() => map?.fit(true, false)} raised={narrow && !!uni} />

  <footer class="bottom" bind:this={footerEl}>
    <Legend countryView={hub?.kind === 'country'} uniMode={hub?.stationMode === 'uni'} note={yearsMode ? t('legendCountsYears') : undefined} />
    <span class="brand">unist.hr</span>
  </footer>

  <div class="sr-only" aria-live="polite">{announce}</div>
</div>

<style>
  .app {
    position: relative;
    height: 100%;
    overflow: hidden;
  }
  .map {
    position: absolute;
    inset: 0;
  }
  header.top {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    padding: 22px 32px 0;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    pointer-events: none;
    background: linear-gradient(var(--bg) 70%, rgba(232, 228, 218, 0));
    padding-bottom: 10px;
  }
  header.top > :global(*) {
    pointer-events: auto;
  }
  .search-slot {
    flex: 0 0 auto;
    width: min(340px, 40vw);
  }
  footer.bottom {
    position: absolute;
    left: 32px;
    right: 32px;
    bottom: 0;
    padding: 10px 0 14px;
    border-top: 1px solid var(--rule);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    background: var(--bg);
  }
  .brand {
    font-weight: 750;
    font-size: 14px;
    letter-spacing: 0.01em;
  }
  .status,
  .empty {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 10px;
    text-align: center;
    pointer-events: none;
    color: var(--muted);
  }
  .empty {
    inset: auto 0 22% 0;
  }
  .empty p {
    margin: 0 16px;
    line-height: 1.6;
    background: var(--panel);
    padding: 10px 16px;
    border-radius: 10px;
    box-shadow: var(--shadow);
    color: var(--ink);
    pointer-events: auto;
  }
  .empty a,
  .status .btn {
    pointer-events: auto;
  }
  .skeleton-ring {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    border: 7px solid var(--ink);
    opacity: 0.25;
    animation: pulse 1.2s ease-in-out infinite alternate;
  }
  .skeleton-ring.broken {
    border-style: dashed;
    animation: none;
  }
  @keyframes pulse {
    to {
      opacity: 0.6;
      transform: scale(1.06);
    }
  }
  .btn {
    border: 0;
    background: var(--ink);
    color: #fff;
    padding: 8px 14px;
    border-radius: 999px;
    cursor: pointer;
  }
  .skip {
    position: absolute;
    left: 50%;
    bottom: 64px;
    transform: translateX(-50%);
    border: 1px solid var(--rule);
    background: var(--panel);
    padding: 6px 14px;
    border-radius: 999px;
    font-size: 13px;
    cursor: pointer;
    color: var(--muted);
  }
  .narrow header.top {
    padding: 12px 16px 8px;
    gap: 8px;
  }
  .narrow .search-slot {
    width: auto;
  }
  .narrow footer.bottom {
    left: 16px;
    right: 16px;
    padding: 8px 0 10px;
  }
  .narrow .brand {
    font-size: 12px;
  }
</style>
