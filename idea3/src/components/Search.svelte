<script lang="ts">
  import { type Model, fold } from '../lib/data';
  import { ui, openCity, requestFly } from '../lib/state.svelte';
  import { t, nm } from '../lib/i18n';

  let { model }: { model: Model } = $props();

  type Hit = { kind: 'city' | 'uni' | 'country' | 'unit'; id: string; label: string; sub: string; score: number };
  let q = $state('');
  let open = $state(false);
  let active = $state(0);
  let inputEl: HTMLInputElement | undefined = $state();

  // Search index (folded strings: diacritics-insensitive, "krakow" finds "Kraków").
  const index = $derived.by(() => {
    const m = model;
    const out: { hit: Omit<Hit, 'score'>; keys: string[] }[] = [];
    for (const c of m.cities) out.push({ hit: { kind: 'city', id: c.key, label: nm(c.name), sub: nm(c.country.name) }, keys: [c.name.hr ?? '', c.name.en] });
    for (const c of m.cities) for (const p of c.partners) out.push({ hit: { kind: 'uni', id: p.id, label: p.name.en, sub: `${nm(c.name)}, ${nm(c.country.name)}` }, keys: [p.name.en, p.name.local ?? '', p.short ?? '', p.id] });
    const countries = new Set(m.cities.map((c) => c.country.code));
    for (const code of countries) { const c = m.country.get(code)!; out.push({ hit: { kind: 'country', id: code, label: nm(c.name), sub: t('kindCountry') }, keys: [c.name.hr ?? '', c.name.en] }); }
    for (const u of m.units) out.push({ hit: { kind: 'unit', id: u.id, label: u.kind === 'sveuciliste' ? t('central') : nm(u.name), sub: u.short }, keys: [u.short, u.name.hr ?? '', u.name.en] });
    return out.map((e) => ({ ...e, keys: e.keys.filter(Boolean).map(fold) }));
  });

  const hits = $derived.by((): Hit[] => {
    const f = fold(q.trim());
    if (!f) return [];
    const kindBoost = { city: 3, country: 2.5, unit: 2, uni: 1 };
    const res: Hit[] = [];
    for (const e of index) {
      let best = 0;
      for (const k of e.keys) {
        const i = k.indexOf(f);
        if (i === 0) best = Math.max(best, 10);
        else if (i > 0) best = Math.max(best, k[i - 1] === ' ' || k[i - 1] === '-' ? 6 : 3);
      }
      if (best) res.push({ ...e.hit, score: best + kindBoost[e.hit.kind] });
    }
    return res.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, 8);
  });

  const kindLabel = { city: t('kindCity'), uni: t('kindUni'), country: t('kindCountry'), unit: t('kindUnit') };

  function choose(h: Hit) {
    const m = model;
    const outsideFilter = (keys: string[]) => ui.units.length > 0 && !keys.some((k) => m.cityByKey.get(k)!.agreements.some((a) => ui.units.includes(a.a)));
    if (h.kind === 'city') {
      if (outsideFilter([h.id])) ui.units = [];
      openCity(h.id);
    } else if (h.kind === 'uni') {
      const c = m.cityOfInst.get(h.id)!;
      if (ui.units.length && !c.agreements.some((a) => a.b === h.id && ui.units.includes(a.a))) ui.units = [];
      openCity(c.key, { inst: h.id });
    } else if (h.kind === 'country') {
      const keys = m.cities.filter((c) => c.country.code === h.id).map((c) => c.key);
      if (outsideFilter(keys)) ui.units = [];
      if (keys.length === 1) openCity(keys[0]);
      else { openCity(null); requestFly(keys); }
    } else {
      ui.units = [h.id];
      openCity(null);
    }
    q = '';
    open = false;
    inputEl?.blur();
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); open = true; active = Math.min(active + 1, hits.length - 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(active - 1, 0); }
    else if (e.key === 'Enter' && hits[active]) { e.preventDefault(); choose(hits[active]); }
    else if (e.key === 'Escape') { q = ''; open = false; }
  }
</script>

<div class="search">
  <svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M13 13l4.5 4.5" /></svg>
  <input
    bind:this={inputEl}
    bind:value={q}
    type="search"
    placeholder={t('searchPlaceholder')}
    aria-label={t('searchLabel')}
    role="combobox"
    aria-expanded={open && q.length > 0}
    aria-controls="search-list"
    aria-autocomplete="list"
    aria-activedescendant={open && hits[active] ? `sr-${active}` : undefined}
    autocomplete="off"
    spellcheck="false"
    oninput={() => { open = true; active = 0; }}
    onfocus={() => (open = true)}
    onblur={() => setTimeout(() => (open = false), 150)}
    onkeydown={onKey}
  />
  {#if open && q.trim()}
    <ul id="search-list" role="listbox">
      {#each hits as h, i (h.kind + h.id)}
        <li id="sr-{i}" role="option" aria-selected={i === active} class:active={i === active}
          onpointerdown={(e) => { e.preventDefault(); choose(h); }} onpointerenter={() => (active = i)}>
          <span class="lbl">{h.label}</span>
          <span class="sub">{kindLabel[h.kind]} · {h.sub}</span>
        </li>
      {:else}
        <li class="empty">{t('searchEmpty')}</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .search { position: relative; }
  .icon { position: absolute; left: 15px; top: 50%; width: 17px; height: 17px; transform: translateY(-50%); fill: none; stroke: var(--ink-soft); stroke-width: 2; stroke-linecap: round; pointer-events: none; }
  input {
    width: 100%; box-sizing: border-box; height: 44px; padding: 0 14px 0 40px; border-radius: 999px;
    border: 0; background: var(--surface); box-shadow: 0 0 0 1px var(--rule), 0 1px 2px rgba(20, 33, 61, 0.06);
    color: var(--ink); font: 500 15px var(--font);
  }
  input::placeholder { color: #7A8194; }
  input:focus { outline: none; box-shadow: 0 0 0 2px var(--ink); }
  ul {
    position: absolute; z-index: 20; left: 0; right: 0; top: 46px; margin: 0; padding: 4px; list-style: none;
    background: var(--surface); border: 0; border-radius: 14px; box-shadow: 0 0 0 1px var(--rule), 0 12px 32px rgba(20, 33, 61, 0.16); max-height: 340px; overflow: auto;
  }
  li { padding: 8px 12px; border-radius: 10px; cursor: pointer; display: flex; flex-direction: column; gap: 1px; }
  li.active { background: var(--surface-sunk); }
  .lbl { font-weight: 600; font-size: 14px; color: var(--ink); }
  .sub { font-size: 12px; color: var(--ink-soft); }
  .empty { color: var(--ink-soft); cursor: default; font-size: 14px; }
</style>
