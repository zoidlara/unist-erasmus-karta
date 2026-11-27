<script lang="ts">
  import { t } from '../lib/i18n';
  let { countryView = false, uniMode = false, note }: { countryView?: boolean; uniMode?: boolean; note?: string } = $props();
</script>

<ul class="legend">
  <li><svg viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="5" class="eu" /></svg>{t('legendEu')}</li>
  <li><svg viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="5" class="non" /></svg>{t('legendNonEu')}</li>
  {#if countryView}
    <li class="opt"><svg viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="6.5" class="ixr" /><circle cx="7" cy="7" r="4" class="eu red" /></svg>{t('legendInterchange')}</li>
  {/if}
  <li class="opt note">{note ?? (uniMode ? t('legendCountsUni') : t('legendCountsHome'))}</li>
</ul>

<style>
  .legend {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 18px;
    font-size: 14px;
  }
  li {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  svg {
    width: 14px;
    height: 14px;
    overflow: visible;
  }
  .eu {
    fill: #fff;
    stroke: var(--ink);
    stroke-width: 2;
  }
  .non {
    fill: var(--non-eu);
  }
  .ixr {
    fill: none;
    stroke: var(--ink);
    stroke-width: 1.6;
  }
  .red {
    stroke: #d62728;
  }
  .note {
    color: var(--muted);
    font-size: 13px;
  }
  @media (max-width: 639px) {
    .legend {
      font-size: 12px;
      gap: 4px 12px;
    }
    .note {
      display: none;
    }
    li.opt {
      font-size: 11px;
    }
  }
</style>
