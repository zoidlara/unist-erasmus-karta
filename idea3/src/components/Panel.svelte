<script lang="ts">
  import { type Model, type City, type Unit, cityAgreements, inkFor } from '../lib/data';
  import { ui, openCity, toggleUnit } from '../lib/state.svelte';
  import { t, plural, pluralWord, nm } from '../lib/i18n';
  import Search from './Search.svelte';
  import DestinationCard from './DestinationCard.svelte';

  let { model }: { model: Model } = $props();

  const unitSet = $derived(new Set(ui.units));
  const rows = $derived(
    model.cities
      .map((c) => {
        const ags = cityAgreements(c, unitSet);
        return { c, n: ags.length, partners: new Set(ags.map((a) => a.b)).size, shared: ui.units.length > 1 ? new Set(ags.map((a) => a.a)).size : 0 };
      })
      .filter((r) => r.n > 0),
  );
  const totals = $derived({
    cities: rows.length,
    partners: rows.reduce((s, r) => s + r.partners, 0),
    agreements: rows.reduce((s, r) => s + r.n, 0),
  });
  const maxDest = $derived(Math.max(...model.units.map((u) => u.cityKeys.size)));

  let tab = $state<'units' | 'dest'>('units');
  let sort = $state<'count' | 'country'>('count');
  const byCount = $derived([...rows].sort((a, b) => b.partners - a.partners || b.n - a.n || nm(a.c.name).localeCompare(nm(b.c.name), 'hr')));
  const byCountry = $derived.by(() => {
    const g = new Map<string, typeof rows>();
    for (const r of rows) g.set(r.c.country.code, [...(g.get(r.c.country.code) ?? []), r]);
    return [...g.entries()]
      .map(([code, list]) => ({ country: model.country.get(code)!, list: list.sort((a, b) => nm(a.c.name).localeCompare(nm(b.c.name), 'hr')) }))
      .sort((a, b) => nm(a.country.name).localeCompare(nm(b.country.name), 'hr'));
  });

  const city = $derived(ui.city ? (model.cityByKey.get(ui.city) ?? null) : null);
  const short = (u: Unit) => (u.kind === 'sveuciliste' ? 'UNIST' : u.short);
  const full = (u: Unit) => (u.kind === 'sveuciliste' ? t('central') : nm(u.name));
  const pick = (c: City) => openCity(c.key);
  const selectedUnits = $derived(ui.units.map((id) => model.unitById.get(id)!).filter(Boolean));
</script>

<div class="panel-inner">
  <Search {model} />

  {#if city}
    <DestinationCard {model} {city} />
  {:else}
    <!-- Departure board: the one loud element of the panel. -->
    <section class="board" aria-labelledby="hub-title">
      <div class="board-top">
        <div>
          <p class="dep">{t('departure')}</p>
          <h2 id="hub-title">{t('hubName')}</h2>
          <p class="inst">{t('hubInst')}</p>
        </div>
        <svg class="ring" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="13" /><circle cx="20" cy="20" r="5" class="core" /></svg>
      </div>
      <dl class="flaps">
        {#each [[totals.cities, 'p_dest'], [totals.partners, 'p_partner'], [totals.agreements, 'p_agreement']] as [n, key] (key)}
          <div>
            <dt>{pluralWord(n as number, key as 'p_dest')}</dt>
            <dd aria-label={String(n)}>
              {#each String(n).split('') as digit, i (i)}<span class="flap" aria-hidden="true">{digit}</span>{/each}
            </dd>
          </div>
        {/each}
      </dl>
    </section>

    {#if selectedUnits.length}
      <div class="chips" aria-label={t('filteredFor')}>
        {#each selectedUnits as u (u.id)}
          <button class="chip" onclick={() => toggleUnit(u.id)} aria-label="{t('removeFilter')}: {full(u)}" title={full(u)}>
            {short(u)} <span aria-hidden="true">×</span>
          </button>
        {/each}
        <button class="chip-clear" onclick={() => (ui.units = [])}>{t('clearFilter')}</button>
      </div>
    {/if}

    <div class="tabs" role="tablist">
      <button role="tab" id="tab-units" aria-selected={tab === 'units'} aria-controls="panel-units" onclick={() => (tab = 'units')}>
        {t('tabUnits')} <span class="n">{model.units.length}</span>
      </button>
      <button role="tab" id="tab-dest" aria-selected={tab === 'dest'} aria-controls="panel-dest" onclick={() => (tab = 'dest')}>
        {t('tabDest')} <span class="n">{rows.length}</span>
      </button>
    </div>

    {#if tab === 'units'}
      <div id="panel-units" role="tabpanel" aria-labelledby="tab-units">
        <p class="hint">{t('unitsHint')}</p>
        <ul class="units">
          <li>
            <button class="unit all" aria-pressed={ui.units.length === 0} onclick={() => (ui.units = [])}>
              <span class="check" aria-hidden="true"></span>
              <span class="name"><span class="short">{t('allUnits')}</span></span>
              <span class="count">{model.cities.length}</span>
            </button>
          </li>
          {#each model.units as u (u.id)}
            <li>
              <button
                class="unit"
                style="--fill:{(u.cityKeys.size / maxDest) * 100}%"
                aria-pressed={unitSet.has(u.id)}
                onclick={() => toggleUnit(u.id)}
                onpointerenter={() => (ui.hoverUnit = u.id)}
                onpointerleave={() => (ui.hoverUnit = null)}
                onfocus={() => (ui.hoverUnit = u.id)}
                onblur={() => (ui.hoverUnit = null)}
              >
                <span class="check" aria-hidden="true"></span>
                <span class="name">
                  <span class="short">{short(u)}</span>
                  <span class="full">{full(u)}</span>
                </span>
                <span class="count" aria-label={plural(u.cityKeys.size, 'p_dest')}>{u.cityKeys.size}</span>
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {:else}
      <div id="panel-dest" role="tabpanel" aria-labelledby="tab-dest">
        <div class="seg" role="group" aria-label={t('tabDest')}>
          <button aria-pressed={sort === 'count'} onclick={() => (sort = 'count')}>{t('sortByCount')}</button>
          <button aria-pressed={sort === 'country'} onclick={() => (sort = 'country')}>{t('sortByCountry')}</button>
        </div>
        {#snippet destRow(r: (typeof rows)[number], showCountry: boolean)}
          <li>
            <button
              class="dest"
              class:hover={ui.hoverCity === r.c.key}
              onclick={() => pick(r.c)}
              onpointerenter={() => (ui.hoverCity = r.c.key)}
              onpointerleave={() => (ui.hoverCity = null)}
              onfocus={() => (ui.hoverCity = r.c.key)}
              onblur={() => (ui.hoverCity = null)}
            >
              <svg class="glyph" viewBox="0 0 22 12" aria-hidden="true">
                <path d="M1 6 H14" stroke={inkFor(r.c.region.color)} />
                <circle cx="16" cy="6" r="4" fill={r.c.country.eu ? '#fff' : 'var(--non-eu)'} stroke={inkFor(r.c.region.color)} />
              </svg>
              <span class="where">
                <span class="city">{nm(r.c.name)}</span>
                {#if showCountry}<span class="ctry">{nm(r.c.country.name)}{r.c.country.eu ? '' : `, ${t('nonEu')}`}</span>{/if}
              </span>
              {#if r.shared > 1}<span class="shared" title="{t('sharedBy')} {plural(r.shared, 'p_unit')}">×{r.shared}</span>{/if}
              <span class="cnt"><b>{r.partners}</b> {pluralWord(r.partners, 'p_uni')}</span>
            </button>
          </li>
        {/snippet}
        {#if rows.length === 0}
          <p class="hint">{t('noDestinations')}</p>
        {:else if sort === 'count'}
          <ul class="dests">
            {#each byCount as r (r.c.key)}{@render destRow(r, true)}{/each}
          </ul>
        {:else}
          {#each byCountry as g (g.country.code)}
            <h3 class="country">{nm(g.country.name)} <span class="tag" class:noneu={!g.country.eu}>{g.country.eu ? t('eu') : t('nonEu')}</span></h3>
            <ul class="dests">
              {#each g.list as r (r.c.key)}{@render destRow(r, false)}{/each}
            </ul>
          {/each}
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .panel-inner { display: flex; flex-direction: column; gap: 16px; padding: 16px 18px 32px; }

  /* departure board */
  .board { background: var(--ink); color: #fff; border-radius: 14px; padding: 16px 16px 14px; }
  .board-top { display: flex; justify-content: space-between; align-items: flex-start; }
  .dep { margin: 0; font-size: 12.5px; color: rgba(255, 255, 255, 0.62); }
  .board h2 { margin: 2px 0 0; font: 800 40px/0.95 var(--font); font-stretch: 125%; letter-spacing: -0.01em; }
  .inst { margin: 6px 0 0; font-size: 13.5px; color: rgba(255, 255, 255, 0.8); }
  .ring { width: 38px; height: 38px; flex: none; }
  .ring circle { fill: none; stroke: #fff; stroke-width: 4; }
  .ring .core { fill: #fff; stroke: none; opacity: 0.25; }
  .flaps { display: grid; grid-template-columns: repeat(3, auto); justify-content: space-between; gap: 10px; margin: 18px 0 0; }
  .flaps div { display: flex; flex-direction: column-reverse; gap: 6px; }
  .flaps dt { font-size: 12px; color: rgba(255, 255, 255, 0.7); }
  .flaps dd { margin: 0; display: flex; gap: 2px; }
  .flap {
    position: relative; display: inline-grid; place-items: center; width: 22px; height: 30px; border-radius: 4px;
    background: #0B1428; color: #F7F3E8; font: 700 19px/1 var(--font); font-stretch: 112%; font-variant-numeric: tabular-nums;
    box-shadow: inset 0 -1px 0 rgba(255, 255, 255, 0.06);
  }
  .flap::after { content: ''; position: absolute; left: 0; right: 0; top: 50%; height: 1px; background: rgba(0, 0, 0, 0.55); box-shadow: 0 1px 0 rgba(255, 255, 255, 0.05); }

  /* filter chips */
  .chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: -4px; }
  .chip {
    display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px; border: 0;
    background: var(--ink); color: #fff; font: 700 12.5px/1 var(--font); cursor: pointer;
  }
  .chip span { opacity: 0.7; font-weight: 400; font-size: 14px; }
  .chip-clear { border: 0; background: none; padding: 4px 2px; color: var(--link); font: 600 12.5px var(--font); cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }

  /* tabs */
  .tabs { display: flex; gap: 22px; border-bottom: 1.5px solid var(--rule); }
  .tabs button {
    border: 0; background: none; padding: 8px 0 9px; margin-bottom: -1.5px; cursor: pointer;
    font: 650 15px var(--font); color: var(--ink-soft); border-bottom: 2.5px solid transparent;
  }
  .tabs button[aria-selected='true'] { color: var(--ink); border-bottom-color: var(--ink); }
  .tabs .n { font-weight: 500; color: var(--ink-soft); font-variant-numeric: tabular-nums; margin-left: 2px; }

  .hint { margin: 0 0 8px; font-size: 13px; color: var(--ink-soft); }
  ul { list-style: none; margin: 0; padding: 0; }

  /* unit rows: the bar is the row's own background */
  .units { display: flex; flex-direction: column; gap: 3px; }
  .unit {
    width: 100%; display: grid; grid-template-columns: 18px 1fr auto; column-gap: 11px; align-items: center;
    padding: 8px 12px 8px 10px; border: 0; border-radius: 9px; text-align: left; cursor: pointer; font: inherit; color: var(--ink);
    background: linear-gradient(90deg, var(--bar) var(--fill, 0%), transparent var(--fill, 0%)) no-repeat, transparent;
    box-shadow: inset 0 0 0 1px transparent; transition: box-shadow 0.15s, background-color 0.15s;
  }
  .unit:hover, .unit:focus-visible { background-color: var(--surface-hover); }
  .unit[aria-pressed='true'] { background-color: var(--surface); box-shadow: inset 0 0 0 1.5px var(--ink); }
  .unit.all { background: none; }
  .unit.all[aria-pressed='true'] { background: var(--surface); }
  .check { width: 18px; height: 18px; border-radius: 50%; border: 1.8px solid var(--ink-soft); position: relative; background: var(--surface); }
  .unit[aria-pressed='true'] .check { background: var(--ink); border-color: var(--ink); }
  .unit[aria-pressed='true'] .check::after { content: ''; position: absolute; left: 5px; top: 2px; width: 4px; height: 8px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg); }
  .name { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
  .short { font-weight: 700; font-size: 14.5px; }
  .full { font-size: 12.5px; color: var(--ink-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .count { font-weight: 700; font-size: 15px; color: var(--count); font-variant-numeric: tabular-nums; }

  /* destinations */
  .seg { display: inline-flex; padding: 3px; gap: 2px; background: var(--surface-sunk); border-radius: 999px; margin-bottom: 8px; }
  .seg button { border: 0; background: transparent; padding: 5px 12px; border-radius: 999px; font: 600 12.5px var(--font); color: var(--ink-soft); cursor: pointer; }
  .seg button[aria-pressed='true'] { background: var(--surface); color: var(--ink); box-shadow: 0 1px 2px rgba(20, 33, 61, 0.15); }
  .country { margin: 14px 0 4px; font-size: 14px; font-weight: 700; color: var(--ink); display: flex; align-items: center; gap: 7px; }
  .tag { padding: 1px 7px; border-radius: 999px; border: 1.3px solid var(--ink); font-size: 11px; font-weight: 700; background: #fff; }
  .tag.noneu { background: var(--non-eu); border-color: var(--non-eu); color: #fff; }
  .dests { display: flex; flex-direction: column; }
  .dest {
    width: 100%; display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 0; border-radius: 9px;
    background: transparent; font: inherit; color: var(--ink); text-align: left; cursor: pointer;
  }
  .dest:hover, .dest.hover, .dest:focus-visible { background: var(--surface-hover); }
  .glyph { flex: none; width: 22px; height: 12px; overflow: visible; }
  .glyph path { stroke-width: 2.5; stroke-linecap: round; fill: none; }
  .glyph circle { stroke-width: 2; }
  .where { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .city { font-size: 14.5px; font-weight: 650; }
  .ctry { font-size: 12.5px; color: var(--ink-soft); }
  .cnt { font-size: 12.5px; color: var(--ink-soft); white-space: nowrap; }
  .cnt b { font-size: 15px; color: var(--ink); font-variant-numeric: tabular-nums; margin-right: 2px; }
  .shared { font-size: 11.5px; font-weight: 700; color: #fff; background: var(--ink); border-radius: 999px; padding: 1px 7px; }
</style>
