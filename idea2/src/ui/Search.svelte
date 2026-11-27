<script lang="ts">
  import { tick } from 'svelte';
  import { norm, type SearchItem } from '../lib/data';
  import { t } from '../lib/i18n';

  let { items, onPick, narrow }: { items: SearchItem[]; onPick: (i: SearchItem) => void; narrow: boolean } = $props();

  let q = $state('');
  let open = $state(false);
  let active = $state(0);
  let expanded = $state(false);
  let input = $state<HTMLInputElement>();

  const TYPE_ORDER = { country: 0, unit: 1, uni: 2 } as const;

  const results = $derived.by(() => {
    const nq = norm(q.trim());
    if (!nq) return [];
    const tokens = nq.split(/\s+/);
    const scored: { item: SearchItem; score: number }[] = [];
    for (const item of items) {
      if (!tokens.every((tk) => item.hay.includes(tk))) continue;
      const label = norm(item.label);
      let score = TYPE_ORDER[item.type];
      if (label.startsWith(nq)) score -= 30;
      else if (new RegExp(`(^|[\\s(–-])${escapeRe(tokens[0])}`).test(item.hay)) score -= 15;
      scored.push({ item, score });
    }
    return scored
      .sort((a, b) => a.score - b.score || a.item.label.localeCompare(b.item.label, 'hr'))
      .slice(0, 8)
      .map((s) => s.item);
  });

  function escapeRe(s: string) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function pick(item: SearchItem) {
    onPick(item);
    q = '';
    open = false;
    if (narrow) expanded = false;
    input?.blur();
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      open = true;
      active = Math.min(active + 1, results.length - 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      active = Math.max(active - 1, 0);
    } else if (e.key === 'Enter') {
      if (results[active]) {
        e.preventDefault();
        pick(results[active]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (q) q = '';
      else {
        open = false;
        if (narrow) expanded = false;
        input?.blur();
      }
    }
  }

  async function expand() {
    expanded = true;
    await tick();
    input?.focus();
  }

  const typeLabel = (ty: SearchItem['type']) => (ty === 'country' ? t('typeCountry') : ty === 'unit' ? t('typeUnit') : t('typeUni'));
</script>

<div class="search" class:narrow class:expanded role="search">
  {#if narrow && !expanded}
    <button class="icon-btn" onclick={expand} aria-label={t('searchOpen')}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M13 13l4.5 4.5" /></svg>
    </button>
  {:else}
    <div class="combo">
      <svg class="mag" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M13 13l4.5 4.5" /></svg>
      <input
        bind:this={input}
        bind:value={q}
        type="search"
        role="combobox"
        aria-label={t('searchLabel')}
        aria-expanded={open && q.trim().length > 0}
        aria-controls="search-list"
        aria-autocomplete="list"
        aria-activedescendant={open && results[active] ? `search-opt-${active}` : undefined}
        placeholder={t('searchPlaceholder')}
        autocomplete="off"
        spellcheck="false"
        oninput={() => {
          open = true;
          active = 0;
        }}
        onfocus={() => (open = true)}
        onblur={() =>
          setTimeout(() => {
            open = false;
            if (narrow && !q) expanded = false;
          }, 150)}
        onkeydown={onKey}
      />
      {#if narrow}
        <button
          class="close"
          aria-label={t('searchClose')}
          onclick={() => {
            q = '';
            expanded = false;
          }}>×</button
        >
      {/if}
    </div>
    {#if open && q.trim()}
      <ul id="search-list" role="listbox" aria-label={t('searchLabel')}>
        {#each results as r, i (r.type + r.id)}
          <li
            id="search-opt-{i}"
            role="option"
            aria-selected={i === active}
            class:active={i === active}
            onmousedown={(e) => {
              e.preventDefault();
              pick(r);
            }}
            onmouseenter={() => (active = i)}
          >
            <span class="type type-{r.type}">{typeLabel(r.type)}</span>
            <span class="txt"><span class="lbl">{r.label}</span><span class="subl">{r.sub}</span></span>
          </li>
        {/each}
        {#if !results.length}
          <li class="none" role="option" aria-selected="false" aria-disabled="true">{t('searchNone', { q })}</li>
        {/if}
      </ul>
    {/if}
  {/if}
</div>

<style>
  .search {
    position: relative;
  }
  .combo {
    position: relative;
    display: flex;
    align-items: center;
  }
  .mag {
    position: absolute;
    left: 12px;
    width: 18px;
    height: 18px;
    pointer-events: none;
  }
  svg {
    fill: none;
    stroke: var(--ink);
    stroke-width: 2;
    stroke-linecap: round;
  }
  input {
    width: 100%;
    height: 42px;
    border-radius: 999px;
    border: 1px solid var(--rule);
    background: var(--panel);
    padding: 0 16px 0 38px;
    font: inherit;
    font-size: 15px;
    color: var(--ink);
    box-shadow: 0 1px 3px rgba(20, 33, 61, 0.08);
  }
  input::-webkit-search-cancel-button,
  input::-webkit-search-decoration {
    -webkit-appearance: none;
    appearance: none;
  }
  input::placeholder {
    color: #7b8190;
  }
  input:focus {
    outline: 2.5px solid var(--count);
    outline-offset: 1px;
    background: #fff;
  }
  ul {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    right: 0;
    margin: 0;
    padding: 6px;
    list-style: none;
    background: #fff;
    border-radius: 14px;
    box-shadow: var(--shadow);
    max-height: min(60vh, 420px);
    overflow-y: auto;
    z-index: 20;
  }
  li {
    display: flex;
    gap: 10px;
    align-items: baseline;
    padding: 8px 10px;
    border-radius: 9px;
    cursor: pointer;
  }
  li.active {
    background: rgba(31, 111, 181, 0.1);
  }
  .type {
    flex: 0 0 72px;
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
  }
  .type-country {
    color: var(--line-mediteran);
  }
  .type-unit {
    color: #8a3d74;
  }
  .txt {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .lbl {
    font-weight: 600;
    font-size: 14px;
  }
  .subl {
    font-size: 12.5px;
    color: var(--muted);
  }
  .none {
    color: var(--muted);
    cursor: default;
  }
  .icon-btn {
    width: 40px;
    height: 40px;
    border-radius: 999px;
    border: 1px solid var(--rule);
    background: var(--panel);
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .icon-btn svg {
    width: 18px;
    height: 18px;
  }
  .close {
    position: absolute;
    right: 6px;
    width: 32px;
    height: 32px;
    border: 0;
    background: transparent;
    font-size: 22px;
    line-height: 1;
    cursor: pointer;
    color: var(--muted);
  }
  .narrow.expanded {
    position: absolute;
    top: 0;
    right: 0;
    width: calc(100vw - 32px);
    z-index: 30;
  }
  .narrow input {
    padding-right: 40px;
  }
  .type {
    flex-basis: 64px;
  }
</style>
