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

    let { id, x, y, text, width = 7, passthrough = false, onDismiss }: Props = $props();

    const NARROW_MEDIA_QUERY = '(max-width: 768px)';
    const MOBILE_WIDTH_PCT = 86;
    const EDGE_MARGIN_PCT = 4;

    let visible = $state(false);
    let isNarrow = $state(false);

    onMount(() => {
        setTimeout(() => {
            visible = true;
        }, 10);

        const mq = window.matchMedia(NARROW_MEDIA_QUERY);
        isNarrow = mq.matches;
        const onChange = (event: MediaQueryListEvent) => {
            isNarrow = event.matches;
        };
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
    });

    function handleClick() {
        onDismiss(id);
    }

    let displayWidth = $derived(isNarrow ? MOBILE_WIDTH_PCT : width);
    let left = $derived(
        Math.max(EDGE_MARGIN_PCT, Math.min(100 - displayWidth - EDGE_MARGIN_PCT, x - (displayWidth + 1) * 0.5))
    );
    let bottom = $derived(100 - y);
</script>

{#if passthrough}
    <div
        class="tooltip"
        class:visible
        class:passthrough
        class:narrow={isNarrow}
        style="bottom: {bottom}%; left: {left}%; width: {displayWidth}%"
    >
        <p class="tooltip-text">{text}</p>
        <button
            type="button"
            class="dismiss-btn"
            onclick={e => {
                e.stopPropagation();
                handleClick();
            }}
            onkeydown={e => e.key === 'Enter' && handleClick()}
        >
            Got it
        </button>
    </div>
{:else}
    <button
        type="button"
        class="tooltip"
        class:visible
        class:narrow={isNarrow}
        style="bottom: {bottom}%; left: {left}%; width: {displayWidth}%"
        onclick={handleClick}
        onkeydown={e => e.key === 'Enter' && handleClick()}
        title="Click to dismiss"
    >
        {text}
    </button>
{/if}

<style>
    .tooltip {
        position: absolute;
        box-sizing: border-box;
        background: rgba(0, 0, 0, 0.4);
        color: var(--text-primary);
        padding: 0.625rem 0.875rem;
        border-radius: 8px;
        border: 2px solid #60a5fa;
        font-size: 0.8125rem;
        line-height: 1.35;
        z-index: 100;
        pointer-events: auto;
        opacity: 0;
        transition:
            opacity 0.3s ease-in,
            transform 0.2s ease;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
        text-align: center;
        cursor: pointer;
        touch-action: manipulation;
    }

    .tooltip:not(.narrow) {
        min-width: 11.5rem;
        max-width: 280px;
    }

    .tooltip.passthrough {
        pointer-events: none;
        cursor: default;
        display: flex;
        flex-direction: column;
        gap: 0.375rem;
    }

    .tooltip-text {
        margin: 0;
    }

    .tooltip.passthrough .dismiss-btn {
        pointer-events: auto;
        cursor: pointer;
        margin: 0;
        padding: 0.25rem 0.75rem;
        font-size: 0.8125rem;
        border: 1px solid #60a5fa;
        border-radius: 6px;
        background: rgba(96, 165, 250, 0.2);
        color: var(--text-primary);
        touch-action: manipulation;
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

    .tooltip.narrow:hover,
    .tooltip.narrow:active,
    .tooltip.passthrough:hover,
    .tooltip.passthrough:active {
        transform: none;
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

    @media (max-width: 768px) {
        .tooltip {
            padding: 1rem;
            font-size: 0.9375rem;
        }

        .tooltip.passthrough {
            gap: 0.75rem;
        }

        .tooltip.passthrough .dismiss-btn {
            min-height: 44px;
            width: 100%;
            padding: 0.625rem 1rem;
            font-size: 1rem;
            font-weight: 500;
        }
    }
</style>
