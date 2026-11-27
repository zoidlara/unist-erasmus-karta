<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { Model } from '../lib/data';
  import type { Agreement, Institution } from '../lib/types';
  import { t, nm, plural, iscedName, dict } from '../lib/i18n';

  let {
    model,
    uni,
    unitId,
    narrow,
    onClose,
    onMounted,
    years,
    year,
    el = $bindable(),
  }: {
    model: Model;
    uni: Institution;
    unitId?: string;
    narrow: boolean;
    onClose: () => void;
    onMounted: () => void;
    years?: number[]; // "godine" page: show mobilities per year
    year?: number;
    el?: HTMLElement;
  } = $props();

  let heading = $state<HTMLElement>();

  const country = $derived(model.country.get(uni.country));
  const agreements = $derived(model.byPartner.get(uni.id) ?? []);
  const groups = $derived.by(() => {
    const byUnit = new Map<string, Agreement[]>();
    for (const a of agreements) {
      if (!byUnit.has(a.a)) byUnit.set(a.a, []);
      byUnit.get(a.a)!.push(a);
    }
    const order = [...model.units.map((u) => u.id), model.homeId];
    return [...byUnit.entries()]
      .sort((x, y) => (x[0] === unitId ? -1 : y[0] === unitId ? 1 : order.indexOf(x[0]) - order.indexOf(y[0])))
      .map(([id, ags]) => ({ id, ags, unit: model.inst.get(id) }));
  });
  const levels = dict('levels');
  const types = dict('types');
  const unitName = (id: string) => (id === model.homeId ? t('shared') : nm(model.inst.get(id)!.name));

  onMount(async () => {
    onMounted();
    await tick();
    heading?.focus({ preventScroll: true });
  });

  $effect(() => {
    void uni.id;
    tick().then(() => heading?.focus({ preventScroll: true }));
  });

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && !e.defaultPrevented) {
      e.preventDefault();
      onClose();
    }
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="card" class:sheet={narrow} bind:this={el} role="dialog" aria-modal="false" aria-labelledby="uni-card-title">
  {#if narrow}<div class="handle" aria-hidden="true"></div>{/if}
  <button class="x" onclick={onClose} aria-label={t('close')}>×</button>
  <header>
    <h2 id="uni-card-title" tabindex="-1" bind:this={heading}>{model.uniName(uni)}</h2>
    {#if uni.name.local && uni.name.local !== uni.name.en}
      <p class="local" lang="">{uni.name.local}</p>
    {/if}
    <p class="where">
      {model.cityName(uni)}, {country ? nm(country.name) : uni.country}
      <span class="tag" class:non={country && !country.eu}>{country?.eu ? t('eu') : t('nonEu')}</span>
    </p>
    {#if years}
      <p class="mobtotal">
        {t('cardMobilitiesTotal', { period: model.period(year) })}: <strong>{plural(model.mobOf(agreements, year), 'mobility')}</strong>
      </p>
    {/if}
  </header>

  <h3>{t('cardAgreements')} · {plural(agreements.length, 'agreement')}</h3>
  <ul class="groups">
    {#each groups as g, gi (g.id)}
      {#if unitId && gi === 1 && groups[0].id === unitId}
        <li class="divider">{t('cardOtherUnits')}</li>
      {/if}
      <li class="group" class:current={g.id === unitId}>
        <div class="unit">
          <span class="swatch" style="background:{model.unitColor(g.id)}"></span>
          <span><strong>{g.unit?.short ?? ''}</strong> {unitName(g.id)}</span>
        </div>
        {#each g.ags as a (a.id)}
          <dl>
            <dt>{t('cardFields')}</dt>
            <dd class="fields">
              {#each a.fields as f (f)}<span class="field" title="ISCED {f}">{iscedName(f)}</span>{/each}
            </dd>
            <dt>{t('cardLevels')}</dt>
            <dd>{a.levels.map((l) => levels[l] ?? l).join(', ')}</dd>
            {#if a.places != null}
              <dt>{t('cardPlaces')}</dt>
              <dd>{plural(a.places, 'place')}{a.months ? ` · ${t('months', { n: a.months })}` : ''}</dd>
            {/if}
            <dt>{t('cardTypes')}</dt>
            <dd>{a.types.map((ty) => types[ty] ?? ty).join(', ')}</dd>
            {#if years}
              <dt>{t('cardMobilities')}</dt>
              <dd class="mob">
                {#each years as y (y)}<span class:cur={y === year}>{y}: <b>{model.mob(a, y)}</b></span>{/each}
              </dd>
            {/if}
            {#if a.validFrom}
              <dt>{t('cardValid')}</dt>
              <dd>{a.validFrom} – {a.validTo ?? ''}</dd>
            {/if}
          </dl>
        {/each}
      </li>
    {/each}
  </ul>

  <p class="links">
    {#if uni.url}<a href={uni.url} target="_blank" rel="noopener noreferrer">{t('cardWebsite')} ↗</a>{/if}
    <a href="https://www.unist.hr" target="_blank" rel="noopener noreferrer">{t('cardOffice')} ↗</a>
  </p>
</div>

<style>
  .card {
    position: absolute;
    top: 86px;
    right: 24px;
    bottom: 64px;
    width: 380px;
    max-width: calc(100vw - 32px);
    overflow-y: auto;
    background: var(--panel);
    border-radius: 16px;
    box-shadow: var(--shadow);
    padding: 20px 22px 18px;
    z-index: 10;
    animation: slide-in 0.25s ease-out;
  }
  .card.sheet {
    top: auto;
    left: 0;
    right: 0;
    bottom: 0;
    width: auto;
    max-width: none;
    max-height: 58dvh;
    border-radius: 18px 18px 0 0;
    padding: 10px 16px calc(16px + env(safe-area-inset-bottom));
    animation: sheet-in 0.25s ease-out;
  }
  @keyframes slide-in {
    from {
      transform: translateX(24px);
      opacity: 0;
    }
  }
  @keyframes sheet-in {
    from {
      transform: translateY(40px);
      opacity: 0;
    }
  }
  .handle {
    width: 40px;
    height: 4px;
    border-radius: 2px;
    background: var(--rule);
    margin: 0 auto 8px;
  }
  .x {
    position: absolute;
    top: 10px;
    right: 10px;
    width: 36px;
    height: 36px;
    border-radius: 999px;
    border: 0;
    background: transparent;
    font-size: 26px;
    line-height: 1;
    cursor: pointer;
    color: var(--muted);
  }
  .x:hover {
    background: rgba(20, 33, 61, 0.08);
  }
  h2 {
    margin: 0 36px 4px 0;
    font-size: 20px;
    line-height: 1.2;
    font-weight: 750;
    outline: none;
    overflow-wrap: anywhere;
  }
  .sheet h2 {
    font-size: 18px;
  }
  .local {
    margin: 0 0 6px;
    color: var(--muted);
    font-size: 14px;
  }
  .where {
    margin: 0;
    font-size: 14px;
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .tag {
    font-size: 11px;
    font-weight: 700;
    padding: 1px 8px;
    border-radius: 999px;
    border: 1.5px solid var(--ink);
    background: #fff;
  }
  .tag.non {
    background: var(--non-eu);
    border-color: var(--non-eu);
    color: #fff;
  }
  h3 {
    margin: 18px 0 8px;
    font-size: 12px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  .groups {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 10px;
  }
  .group {
    background: #fff;
    border-radius: 12px;
    padding: 10px 12px;
    border: 1px solid var(--rule);
  }
  .group.current {
    border-color: var(--count);
    box-shadow: 0 0 0 1px var(--count);
  }
  .divider {
    font-size: 12px;
    color: var(--muted);
    margin-top: 4px;
  }
  .unit {
    display: flex;
    gap: 8px;
    align-items: baseline;
    font-size: 14px;
    line-height: 1.3;
  }
  .swatch {
    flex: 0 0 auto;
    width: 12px;
    height: 5px;
    border-radius: 3px;
    transform: translateY(-2px);
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 3px 10px;
    margin: 8px 0 0;
    font-size: 13px;
  }
  dl + dl {
    border-top: 1px dashed var(--rule);
    padding-top: 8px;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
  .fields {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .field {
    background: rgba(31, 111, 181, 0.1);
    color: #164f82;
    border-radius: 6px;
    padding: 1px 6px;
    font-size: 12px;
  }
  .mobtotal {
    margin: 8px 0 0;
    font-size: 14px;
  }
  .mob {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 10px;
    font-variant-numeric: tabular-nums;
  }
  .mob span {
    color: var(--muted);
  }
  .mob b {
    color: var(--ink);
  }
  .mob .cur {
    color: var(--ink);
    background: rgba(31, 111, 181, 0.14);
    border-radius: 5px;
    padding: 0 4px;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
    margin: 16px 0 0;
    font-size: 14px;
    font-weight: 600;
  }
</style>
