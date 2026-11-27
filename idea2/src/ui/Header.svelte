<script lang="ts">
  import type { Snippet } from 'svelte';
  import { formatHash, type ViewState } from '../lib/route';
  import { t } from '../lib/i18n';

  let {
    title,
    subtitle,
    source,
    demo,
    demoTitle,
    altLink,
    crumbs,
    narrow,
    children,
  }: {
    title: string;
    subtitle: string;
    source: string;
    demo: boolean;
    demoTitle: string;
    altLink?: { href: string; label: string };
    crumbs: { label: string; state: ViewState }[];
    narrow: boolean;
    children?: Snippet;
  } = $props();
</script>

<div class="head" class:narrow>
  <p class="source">
    <span>{source}</span>
    {#if demo}<span class="badge" title={demoTitle}>{t('demoBadge')}</span>{/if}
    {#if altLink}<a class="alt" href={altLink.href}>{altLink.label} →</a>{/if}
  </p>
  <h1>{title}</h1>
  <p class="sub">{subtitle}</p>
  {#if crumbs.length > 1}
    <nav aria-label={t('crumbNav')}>
      <ol>
        {#each crumbs as c, i (i)}
          <li>
            {#if i < crumbs.length - 1}
              <a href={formatHash(c.state)}>{c.label}</a>
              <span class="sep" aria-hidden="true">›</span>
            {:else}
              <span aria-current="page">{c.label}</span>
            {/if}
          </li>
        {/each}
      </ol>
    </nav>
  {/if}
  {@render children?.()}
</div>

<style>
  .head {
    min-width: 0;
  }
  .source {
    margin: 0 0 6px;
    font-size: 14px;
    color: var(--muted);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .alt {
    font-size: 13px;
    font-weight: 650;
    text-decoration: none;
  }
  .alt:hover {
    text-decoration: underline;
  }
  .badge {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: #7a3b12;
    background: #fbe0d4;
    border: 1px solid #f3b79c;
    padding: 2px 7px;
    border-radius: 999px;
    cursor: help;
  }
  h1 {
    margin: 0;
    font-size: 40px;
    line-height: 1.05;
    font-weight: 800;
    font-stretch: 125%;
    letter-spacing: -0.01em;
  }
  .sub {
    margin: 6px 0 0;
    font-size: 16px;
    color: #3b4355;
  }
  nav ol {
    list-style: none;
    margin: 10px 0 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    font-size: 14px;
    font-weight: 650;
  }
  nav li {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  nav a {
    color: var(--count);
    text-decoration: none;
    padding: 3px 8px;
    border-radius: 999px;
    background: rgba(31, 111, 181, 0.1);
  }
  nav a:hover {
    background: rgba(31, 111, 181, 0.2);
  }
  nav [aria-current] {
    padding: 3px 8px;
    border-radius: 999px;
    background: var(--ink);
    color: #fff;
  }
  .sep {
    color: var(--muted);
  }
  .narrow .source {
    font-size: 11.5px;
    margin-bottom: 3px;
    gap: 6px;
  }
  .narrow .badge {
    font-size: 9.5px;
    padding: 1px 6px;
  }
  .narrow h1 {
    font-size: 24px;
  }
  .narrow .sub {
    font-size: 13px;
    margin-top: 3px;
  }
  .narrow nav ol {
    margin-top: 6px;
    font-size: 13px;
    flex-wrap: nowrap;
    overflow-x: auto;
  }
</style>
