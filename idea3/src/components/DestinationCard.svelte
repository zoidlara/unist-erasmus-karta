<script lang="ts">
  import { tick } from 'svelte';
  import { type Model, type City, type Agreement, type Unit, cityAgreements, inkFor } from '../lib/data';
  import { ui, openCity } from '../lib/state.svelte';
  import { t, plural, pluralWord, nm, isced } from '../lib/i18n';

  let { model, city }: { model: Model; city: City } = $props();

  const unitSet = $derived(new Set(ui.units));
  const ags = $derived(cityAgreements(city, unitSet));
  const partners = $derived(
    city.partners.map((p) => ({ p, ags: ags.filter((a) => a.b === p.id) })).filter((x) => x.ags.length),
  );
  const units = $derived.by(() => {
    const ids = [...new Set(ags.map((a) => a.a))];
    return ids.map((id) => model.unitById.get(id)!).sort((a, b) => model.units.indexOf(a) - model.units.indexOf(b));
  });
  const filterNames = $derived(ui.units.map((id) => model.unitById.get(id)!).map((u) => (u.kind === 'sveuciliste' ? t('central') : u.short)));

  const short = (u: Unit) => (u.kind === 'sveuciliste' ? 'UNIST' : u.short);
  const full = (u: Unit) => (u.kind === 'sveuciliste' ? t('central') : nm(u.name));
  const levels = (a: Agreement) => a.levels.map((l) => t(`level_${l}`)).join(', ');
  const types = (a: Agreement) => a.types.map((x) => t(`type_${x}`)).join(', ');
  const km = $derived(Math.round(city.distKm / 10) * 10);
  const ink = $derived(inkFor(city.region.color));

  // ── unit → partner diagram ───────────────────────────────────────────────
  const ROW_U = 38, ROW_P = 48;
  let dw = $state(320);
  const leftW = $derived(Math.round(dw * 0.36));
  const rightW = $derived(Math.round(dw * 0.47));
  const H = $derived(Math.max(units.length * ROW_U, partners.length * ROW_P));
  const yU = (i: number) => (H - units.length * ROW_U) / 2 + i * ROW_U + ROW_U / 2;
  const yP = (i: number) => (H - partners.length * ROW_P) / 2 + i * ROW_P + ROW_P / 2;
  const links = $derived(
    ags.map((a) => ({ id: a.id, u: a.a, p: a.b, ui: units.findIndex((u) => u.id === a.a), pi: partners.findIndex((x) => x.p.id === a.b) })).filter((l) => l.ui >= 0 && l.pi >= 0),
  );
  let hot = $state<{ u?: string; p?: string } | null>(null);
  const lit = (l: { u: string; p: string }) => !hot || hot.u === l.u || hot.p === l.p;
  const linkD = (l: { ui: number; pi: number }) => {
    const x1 = leftW + 4, x2 = dw - rightW - 4, g = (x2 - x1) / 2;
    const y1 = yU(l.ui), y2 = yP(l.pi);
    return `M${x1},${y1} C${x1 + g},${y1} ${x2 - g},${y2} ${x2},${y2}`;
  };
  function goPartner(id: string) {
    ui.focusInst = id;
    document.getElementById(`inst-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  let headEl: HTMLHeadingElement | undefined = $state();
  $effect(() => {
    void city.key;
    tick().then(() => {
      headEl?.closest('.panel-scroll')?.scrollTo({ top: 0 });
      headEl?.focus({ preventScroll: true });
      if (ui.focusInst) document.getElementById(`inst-${ui.focusInst}`)?.scrollIntoView({ block: 'nearest' });
    });
  });
</script>

<article class="card" aria-labelledby="card-title">
  <button class="back" onclick={() => openCity(null)}><span aria-hidden="true">←</span> {t('backToList')}</button>

  <!-- boarding pass -->
  <header class="pass" style="--accent:{ink}">
    <div class="ends">
      <div class="end">
        <span class="place">{t('hubName')}</span>
        <span class="sub">{nm(model.country.get(model.home.country)?.name)}</span>
      </div>
      <svg class="flight" viewBox="0 0 80 24" aria-hidden="true">
        <path d="M2 20 Q40 -6 78 20" />
        <circle cx="2" cy="20" r="3" class="from" />
        <circle cx="78" cy="20" r="3" class="to" class:noneu={!city.country.eu} />
      </svg>
      <div class="end right">
        <h2 id="card-title" class="place" tabindex="-1" bind:this={headEl}>{nm(city.name)}</h2>
        <span class="sub">{nm(city.country.name)}</span>
      </div>
    </div>
    <dl class="stub">
      <div><dt>{pluralWord(partners.length, 'p_uni')}</dt><dd>{partners.length}</dd></div>
      <div><dt>{pluralWord(ags.length, 'p_agreement')}</dt><dd>{ags.length}</dd></div>
      <div><dt>{t('distance')}</dt><dd>{km.toLocaleString('hr')} <small>{t('kmUnit')}</small></dd></div>
    </dl>
    <p class="facts">
      <span class="tag" class:noneu={!city.country.eu}>{city.country.eu ? t('eu') : t('nonEu')}</span>
      <span class="region"><i></i>{nm(city.region.name)}</span>
    </p>
  </header>

  {#if ui.units.length}
    <p class="filtered">{t('filteredFor')} <b>{filterNames.join(', ')}</b>. <button class="link" onclick={() => (ui.units = [])}>{t('showAll')}</button></p>
  {/if}

  {#if partners.length}
    <section aria-labelledby="links-title">
      <h3 id="links-title">{t('links')}</h3>
      <p class="hint">{t('linksHint')}</p>
      <div class="diagram" bind:clientWidth={dw} style="height:{H}px">
        <svg width={dw} height={H} aria-hidden="true">
          {#each links as l (l.id)}
            <path d={linkD(l)} class:lit={lit(l)} class:dim={!lit(l)} />
          {/each}
        </svg>
        {#each units as u, i (u.id)}
          <button
            class="node unit" style="top:{yU(i) - ROW_U / 2}px; width:{leftW}px; height:{ROW_U}px"
            class:dim={hot && hot.u !== u.id && !links.some((l) => l.u === u.id && l.p === hot?.p)}
            onpointerenter={() => (hot = { u: u.id })} onpointerleave={() => (hot = null)}
            onfocus={() => (hot = { u: u.id })} onblur={() => (hot = null)}
            title={full(u)}
          >
            <b>{short(u)}</b><span>{full(u)}</span>
          </button>
        {/each}
        {#each partners as { p }, i (p.id)}
          <button
            class="node partner" style="top:{yP(i) - ROW_P / 2}px; width:{rightW}px; height:{ROW_P}px"
            class:dim={hot && hot.p !== p.id && !links.some((l) => l.p === p.id && l.u === hot?.u)}
            onpointerenter={() => (hot = { p: p.id })} onpointerleave={() => (hot = null)}
            onfocus={() => (hot = { p: p.id })} onblur={() => (hot = null)}
            onclick={() => goPartner(p.id)}
          >
            <span>{p.name.en}</span>
          </button>
        {/each}
      </div>
    </section>

    <section aria-labelledby="partners-title">
      <h3 id="partners-title">{t('partnersHeading')}</h3>
      {#each partners as { p, ags: list } (p.id)}
        <article class="pdetail" class:focus={ui.focusInst === p.id} id="inst-{p.id}">
          <h4>{p.name.en}</h4>
          {#if p.name.local && p.name.local !== p.name.en}<p class="local">{p.name.local}</p>{/if}
          <p class="meta">
            {#if p.id.includes(' ')}<span>{t('erasmusCode')} {p.id}</span>{/if}
            {#if p.url}<a href={p.url} target="_blank" rel="noopener noreferrer">{t('website')}</a>{/if}
          </p>
          {#each list as a (a.id)}
            {@const u = model.unitById.get(a.a)!}
            <div class="agreement">
              <p class="via"><span class="pill">{short(u)}</span> {full(u)}</p>
              <ul class="fields">
                {#each a.fields as f (f)}<li title="ISCED {f}">{isced(f)}</li>{/each}
              </ul>
              <dl>
                <dt>{t('levels')}</dt><dd>{levels(a)}</dd>
                {#if a.places}<dt>{t('places')}</dt><dd>{a.places}{a.months ? ` × ${a.months} ${t('monthsUnit')}` : ''}</dd>{/if}
                <dt>{t('types')}</dt><dd>{types(a)}</dd>
                {#if a.validFrom}<dt>{t('validity')}</dt><dd>{a.validFrom} – {a.validTo}</dd>{/if}
              </dl>
            </div>
          {/each}
        </article>
      {/each}
    </section>
  {:else}
    <p class="hint">{t('noDestinations')}</p>
  {/if}
</article>

<style>
  .card { display: flex; flex-direction: column; gap: 18px; }
  .back { align-self: flex-start; background: none; border: 0; padding: 2px 0; color: var(--link); font: 600 14px var(--font); cursor: pointer; }
  .back:hover { text-decoration: underline; text-underline-offset: 3px; }

  /* boarding pass */
  .pass { background: var(--surface); border-radius: 14px; box-shadow: 0 0 0 1px var(--rule); overflow: hidden; border-top: 4px solid var(--accent); }
  .ends { display: grid; grid-template-columns: 1fr 64px 1fr; align-items: end; gap: 8px; padding: 16px 16px 12px; }
  .end { display: flex; flex-direction: column; min-width: 0; }
  .end.right { text-align: right; }
  .place { margin: 0; font: 800 24px/1 var(--font); font-stretch: 118%; color: var(--ink); overflow-wrap: anywhere; outline: none; }
  .end:not(.right) .place { color: var(--ink-soft); }
  .sub { margin-top: 5px; font-size: 13px; color: var(--ink-soft); }
  .flight { width: 64px; height: 22px; margin-bottom: 18px; overflow: visible; }
  .flight path { fill: none; stroke: var(--accent); stroke-width: 2; stroke-dasharray: 3 4; stroke-linecap: round; }
  .flight .from { fill: var(--surface); stroke: var(--ink); stroke-width: 2.5; }
  .flight .to { fill: #fff; stroke: var(--accent); stroke-width: 2.5; }
  .flight .to.noneu { fill: var(--non-eu); }
  .stub {
    display: grid; grid-template-columns: repeat(3, 1fr); margin: 0; padding: 12px 16px; gap: 8px;
    border-top: 1.5px dashed var(--rule); background: var(--surface-sunk);
  }
  .stub div { display: flex; flex-direction: column-reverse; gap: 2px; }
  .stub dt { font-size: 12px; color: var(--ink-soft); }
  .stub dd { margin: 0; font: 750 20px/1.1 var(--font); font-stretch: 112%; color: var(--ink); font-variant-numeric: tabular-nums; }
  .stub small { font-size: 12px; font-weight: 600; }
  .facts { display: flex; align-items: center; gap: 10px; margin: 0; padding: 0 16px 12px; background: var(--surface-sunk); font-size: 13px; color: var(--ink-soft); }
  .tag { padding: 1px 8px; border-radius: 999px; border: 1.5px solid var(--ink); font-size: 11.5px; font-weight: 700; color: var(--ink); background: #fff; }
  .tag.noneu { background: var(--non-eu); border-color: var(--non-eu); color: #fff; }
  .region { display: inline-flex; align-items: center; gap: 6px; }
  .region i { width: 16px; height: 3px; border-radius: 2px; display: inline-block; background: var(--accent); }

  .filtered { margin: -6px 0 0; font-size: 13px; color: var(--ink-soft); }
  .link { background: none; border: 0; padding: 0; color: var(--link); font: inherit; text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }

  h3 { margin: 0; font-size: 16px; font-weight: 700; color: var(--ink); }
  .hint { margin: 3px 0 12px; font-size: 13px; color: var(--ink-soft); }

  /* diagram */
  .diagram { position: relative; }
  .diagram svg { position: absolute; inset: 0; overflow: visible; }
  .diagram path { fill: none; stroke: var(--ink); stroke-width: 2; stroke-linecap: round; transition: opacity 0.15s, stroke-width 0.15s; }
  .diagram path.lit { opacity: 0.75; }
  .diagram path.dim { opacity: 0.1; }
  .node {
    position: absolute; display: flex; flex-direction: column; justify-content: center; gap: 1px; padding: 0 10px;
    border: 0; border-radius: 9px; background: var(--surface); box-shadow: 0 0 0 1px var(--rule); font: inherit; color: var(--ink);
    text-align: left; cursor: default; transition: opacity 0.15s, box-shadow 0.15s; min-width: 0;
  }
  .node:hover, .node:focus-visible { box-shadow: 0 0 0 1.5px var(--ink); }
  .node.dim { opacity: 0.35; }
  .node.unit { left: 0; }
  .node.unit b { font-size: 13.5px; }
  .node.unit span { font-size: 11px; color: var(--ink-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .node.partner { right: 0; cursor: pointer; }
  .node.partner span { font-size: 12.5px; font-weight: 600; line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }

  /* partner details */
  .pdetail { padding: 14px 0 16px; border-top: 1px solid var(--rule); scroll-margin: 12px; }
  .pdetail:first-of-type { border-top: 0; padding-top: 10px; }
  .pdetail.focus h4 { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 3px; }
  h4 { margin: 0; font-size: 15.5px; line-height: 1.3; color: var(--ink); }
  .local { margin: 2px 0 0; font-size: 13px; color: var(--ink-soft); }
  .meta { margin: 4px 0 0; display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12.5px; color: var(--ink-soft); }
  .meta a { color: var(--link); text-underline-offset: 2px; }
  .agreement { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: var(--surface); box-shadow: 0 0 0 1px var(--rule); }
  .via { margin: 0; font-size: 13px; font-weight: 600; color: var(--ink); display: flex; align-items: baseline; gap: 8px; }
  .pill { flex: none; padding: 2px 8px; border-radius: 999px; background: var(--ink); color: #fff; font-size: 11.5px; font-weight: 700; }
  .fields { list-style: none; display: flex; flex-wrap: wrap; gap: 5px; margin: 9px 0 8px; padding: 0; }
  .fields li { padding: 2px 8px; border-radius: 6px; background: var(--surface-sunk); font-size: 12px; color: var(--ink); }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 3px 12px; margin: 0; font-size: 12.5px; }
  dt { color: var(--ink-soft); }
  dd { margin: 0; color: var(--ink); }
</style>
