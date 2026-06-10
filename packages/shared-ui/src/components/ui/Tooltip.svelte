<script lang="ts">
  import { onMount } from 'svelte';

  interface Props {
    id: string;
    x: number; // percentage (0-100)
    y: number; // percentage (0-100)
    text: string;
    width?: number; // percentage
    /** When true, tooltip does not capture pointer events so touches pass through to the map (e.g. drag). Dismiss via button only. */
    passthrough?: boolean;
    onDismiss: (id: string) => void;
  }

  let {
    id,
    x,
    y,
    text,
    width = 7,
    passthrough = false,
    onDismiss
  }: Props = $props();

  let visible = $state(false);

  onMount(() => {
    // Fade in after mount
    setTimeout(() => {
      visible = true;
    }, 10);
  });

  function handleClick() {
    onDismiss(id);
  }

  // Calculate position
  let left = $derived(x - (width + 1) * 0.5);
  let bottom = $derived(100 - y);
</script>

{#if passthrough}
  <div
    class="tooltip"
    class:visible
    class:passthrough
    style="bottom: {bottom}%; left: {left}%; width: {width}%"
  >
    {text}
    <button
      type="button"
      class="dismiss-btn"
      onclick={(e) => { e.stopPropagation(); handleClick(); }}
      onkeydown={(e) => e.key === 'Enter' && handleClick()}
    >
      Got it
    </button>
  </div>
{:else}
  <button
    type="button"
    class="tooltip"
    class:visible
    style="bottom: {bottom}%; left: {left}%; width: {width}%"
    onclick={handleClick}
    onkeydown={(e) => e.key === 'Enter' && handleClick()}
    title="Click to dismiss"
  >
    {text}
  </button>
{/if}

<style>
  .tooltip {
    position: absolute;
    background: rgba(0, 0, 0, 0.4);
    color: var(--text-primary);
    padding: 0.75rem 1rem;
    border-radius: 8px;
    border: 2px solid #60a5fa;
    font-size: 0.875rem;
    line-height: 1.4;
    z-index: 100;
    pointer-events: auto;
    opacity: 0;
    transition: opacity 0.3s ease-in, transform 0.2s ease;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
    text-align: center;
    cursor: pointer;
  }

  .tooltip.passthrough {
    pointer-events: none;
    cursor: default;
  }

  .tooltip.passthrough .dismiss-btn {
    pointer-events: auto;
    cursor: pointer;
    margin-top: 0.5rem;
    padding: 0.25rem 0.75rem;
    font-size: 0.8125rem;
    border: 1px solid #60a5fa;
    border-radius: 6px;
    background: rgba(96, 165, 250, 0.2);
    color: var(--text-primary);
  }

  .tooltip.passthrough .dismiss-btn:hover {
    background: rgba(96, 165, 250, 0.35);
  }
  
  .tooltip.visible {
    opacity: 1;
  }
  
  .tooltip:hover {
    transform: scale(1.05);
    border-color: #93c5fd;
  }
  
  .tooltip:active {
    transform: scale(0.95);
  }
  
  /* Arrow pointing down to the target */
  .tooltip::after {
    content: '';
    position: absolute;
    top: 100%;
    left: 50%;
    transform: translateX(-50%);
    width: 0;
    height: 0;
    border-left: 8px solid transparent;
    border-right: 8px solid transparent;
    border-top: 8px solid #60a5fa;
  }
</style>
