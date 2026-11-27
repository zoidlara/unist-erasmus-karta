<script lang="ts">
  import { t } from '../lib/i18n';
  let { onZoomIn, onZoomOut, onFit, raised = false }: { onZoomIn: () => void; onZoomOut: () => void; onFit: () => void; raised?: boolean } = $props();
</script>

<div class="controls" class:raised role="toolbar" aria-label="Karta">
  <button onclick={onZoomIn} aria-label={t('zoomIn')} title={t('zoomIn')}>
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
  </button>
  <button onclick={onZoomOut} aria-label={t('zoomOut')} title={t('zoomOut')}>
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12" /></svg>
  </button>
  <button onclick={onFit} aria-label={t('fit')} title={t('fit')}>
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" /></svg>
  </button>
</div>

<style>
  .controls {
    position: absolute;
    right: 32px;
    bottom: 64px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    transition: bottom 0.2s;
  }
  button {
    width: 40px;
    height: 40px;
    border-radius: 10px;
    border: 1px solid var(--rule);
    background: var(--panel);
    box-shadow: 0 1px 3px rgba(20, 33, 61, 0.12);
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  button:hover {
    background: #fff;
  }
  svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: var(--ink);
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  @media (max-width: 639px) {
    .controls {
      right: 16px;
      bottom: 52px;
    }
    .controls.raised {
      display: none;
    }
  }
</style>
