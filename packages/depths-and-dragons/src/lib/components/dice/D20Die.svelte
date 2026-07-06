<script lang="ts">
    import type { TheaterRollFlair } from '@dnd/game-core/types';

    interface Props {
        value?: number;
        flair?: TheaterRollFlair;
        animate?: boolean;
    }

    let { value, flair, animate = true }: Props = $props();
</script>

<div
    class="d20"
    class:crit={flair === 'crit'}
    class:fumble={flair === 'fumble'}
    class:animate={animate && value !== undefined}
    aria-label={value !== undefined ? `d20 rolled ${value}` : 'd20'}
>
    <svg viewBox="0 0 40 44" class="d20-shape" aria-hidden="true">
        <polygon
            points="20,2 38,14 32,40 8,40 2,14"
            fill="currentColor"
            stroke="rgba(255,255,255,0.35)"
            stroke-width="1.5"
        />
    </svg>
    <span class="d20-value">{value ?? '·'}</span>
</div>

<style>
    .d20 {
        position: relative;
        width: 2.25rem;
        height: 2.5rem;
        flex-shrink: 0;
        color: #57534e;
    }

    .d20-shape {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.45));
    }

    .d20-value {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 0.72rem;
        font-weight: 700;
        color: #fef3c7;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
        padding-top: 0.15rem;
    }

    .d20.animate {
        animation: d20-tumble 0.45s ease-out;
    }

    .d20.crit {
        color: #d97706;
    }

    .d20.crit .d20-shape {
        animation: crit-pulse 0.9s ease-out 2;
    }

    .d20.fumble {
        color: #7f1d1d;
    }

    .d20.fumble.animate {
        animation:
            d20-tumble 0.45s ease-out,
            fumble-shake 0.35s ease-in-out 0.45s;
    }

    @keyframes d20-tumble {
        0% {
            transform: scale(0.3) rotate(-180deg);
            opacity: 0;
        }
        70% {
            transform: scale(1.08) rotate(12deg);
            opacity: 1;
        }
        100% {
            transform: scale(1) rotate(0deg);
            opacity: 1;
        }
    }

    @keyframes crit-pulse {
        0%,
        100% {
            filter: drop-shadow(0 0 0 rgba(251, 191, 36, 0));
        }
        50% {
            filter: drop-shadow(0 0 6px rgba(251, 191, 36, 0.85));
        }
    }

    @keyframes fumble-shake {
        0%,
        100% {
            transform: translateX(0);
        }
        25% {
            transform: translateX(-2px) rotate(-4deg);
        }
        75% {
            transform: translateX(2px) rotate(4deg);
        }
    }
</style>
