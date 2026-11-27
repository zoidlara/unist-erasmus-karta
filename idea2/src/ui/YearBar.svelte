<script lang="ts">
  import { t } from '../lib/i18n';

  let {
    years,
    year,
    period,
    playing,
    onYear,
    onPlay,
  }: { years: number[]; year?: number; period: string; playing: boolean; onYear: (y?: number) => void; onPlay: () => void } = $props();
</script>

<div class="yearbar" role="group" aria-label={t('yearBarLabel')}>
  <button class="play" onclick={onPlay} aria-label={playing ? t('pause') : t('play')} title={playing ? t('pause') : t('play')}>
    {#if playing}
      <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="3" width="3" height="10" rx="1" /><rect x="9.5" y="3" width="3" height="10" rx="1" /></svg>
    {:else}
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.2v9.6a.6.6 0 0 0 .9.5l7.6-4.8a.6.6 0 0 0 0-1L5.9 2.7a.6.6 0 0 0-.9.5z" /></svg>
    {/if}
  </button>
  <div class="seg">
    {#each years as y (y)}
      <button class:on={year === y} aria-pressed={year === y} onclick={() => onYear(y)}>{y}</button>
    {/each}
    <button class="all" class:on={!year} aria-pressed={!year} onclick={() => onYear(undefined)} title={t('yearAllTitle', { period })}>{t('yearAll')}</button>
  </div>
</div>

<style>
  .yearbar {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
  }
  .play {
    width: 34px;
    height: 34px;
    flex: 0 0 auto;
    border-radius: 999px;
    border: 0;
    background: var(--ink);
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .play svg {
    width: 14px;
    height: 14px;
    fill: #fff;
  }
  .play:hover {
    background: var(--count);
  }
  .seg {
    display: flex;
    background: var(--panel);
    border: 1px solid var(--rule);
    border-radius: 999px;
    padding: 3px;
    gap: 2px;
  }
  .seg button {
    border: 0;
    background: transparent;
    padding: 5px 12px;
    border-radius: 999px;
    font-size: 14px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    color: var(--ink);
  }
  .seg button:hover {
    background: rgba(31, 111, 181, 0.12);
  }
  .seg button.on {
    background: var(--ink);
    color: #fff;
  }
  @media (max-width: 639px) {
    .yearbar {
      margin-top: 6px;
      gap: 6px;
    }
    .play {
      width: 30px;
      height: 30px;
    }
    .seg button {
      padding: 4px 8px;
      font-size: 12.5px;
    }
  }
</style>
