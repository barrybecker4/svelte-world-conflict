<script lang="ts">
    import { onDestroy } from 'svelte';
    import type { Snippet } from 'svelte';
    import type { TurnBannerPlayer } from '../../types';

    interface Props {
        player?: TurnBannerPlayer | null;
        isVisible?: boolean;
        onComplete?: () => void;
        type?: 'turn' | 'elimination' | 'victory';
        duration?: number;
        bannerText?: string;
        winner?: TurnBannerPlayer | 'DRAWN_GAME' | null;
        prefix?: Snippet;
    }

    let {
        player = null,
        isVisible = true,
        onComplete = () => {},
        type = 'turn',
        duration = 2000,
        bannerText = undefined,
        winner = null,
        prefix = undefined
    }: Props = $props();

    let timer: ReturnType<typeof setTimeout> | null = null;
    let animationComplete = $state(false);
    let animating = $state(false);
    let fadingOut = $state(false);

    const hasContent = $derived(
        (type === 'turn' && player) ||
            (type === 'elimination' && player) ||
            type === 'victory'
    );

    $effect(() => {
        if (!hasContent) return;
        animationComplete = false;
        animating = false;
        fadingOut = false;

        setTimeout(() => {
            animating = true;
        }, 10);

        if (timer) {
            clearTimeout(timer);
        }

        if (duration > 0) {
            const fadeStartMs = Math.max(0, duration - 500);
            timer = setTimeout(() => {
                fadingOut = true;
                setTimeout(() => {
                    animationComplete = true;
                    onComplete();
                }, 500);
            }, fadeStartMs);
        }

        return () => {
            if (timer) clearTimeout(timer);
        };
    });

    onDestroy(() => {
        if (timer) {
            clearTimeout(timer);
        }
    });

    const playerColor = $derived(
        player?.color ??
            (winner && winner !== 'DRAWN_GAME' ? winner.color : undefined) ??
            '#60a5fa'
    );
    const isElimination = $derived(type === 'elimination');
    const isVictory = $derived(type === 'victory');

    const resolvedBannerText = $derived(
        (() => {
            if (bannerText !== undefined && bannerText !== '') return bannerText;
            if (type === 'victory') {
                if (winner === 'DRAWN_GAME') return 'Game Draw!';
                if (winner) return `${winner.name} Won!`;
                return 'Game Over';
            }
            if (type === 'elimination' && player)
                return `${player.name} has been eliminated!`;
            if (player) return `${player.name}'s turn`;
            return '';
        })()
    );

    function skipBanner() {
        if (timer) clearTimeout(timer);
        animationComplete = true;
        onComplete();
    }
</script>

{#if isVisible && !animationComplete}
    <div
        class="banner-container"
        onclick={skipBanner}
        onkeydown={(e) => e.key === 'Enter' && skipBanner()}
        role="button"
        tabindex="0"
    >
        <div
            class="banner"
            class:animating
            class:fading-out={fadingOut}
            class:elimination={isElimination}
            class:victory={isVictory}
            style="background: {playerColor};"
        >
            {#if prefix}
                <span class="banner-prefix">
                    {@render prefix()}
                </span>
            {/if}
            <span class="banner-text">{resolvedBannerText}</span>
        </div>
    </div>
{/if}

<style>
    .banner-container {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 1000;
        pointer-events: none;
        cursor: pointer;
    }

    .banner {
        position: absolute;
        top: 40%;
        left: 0;
        width: 100%;
        min-height: 3.5rem;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        padding: 0.4em 1rem;
        border: 2px solid black;
        color: white;
        z-index: 100;
        font-size: clamp(1.5rem, 5vh, 6rem);
        box-shadow:
            0 10px 10px 5px rgba(0, 0, 0, 0.7),
            inset 0 20px 2px rgba(255, 255, 255, 0.05);
        text-shadow: 2px 2px #000;
        transition:
            opacity 0.8s ease-in-out,
            transform 0.8s ease-in-out;
        pointer-events: auto;
        box-sizing: border-box;

        opacity: 0;
        transform: translate3d(10px, -20px, 0);
    }

    .banner-prefix {
        display: inline-flex;
        flex-shrink: 0;
    }

    .banner-text {
        text-align: center;
        overflow-wrap: anywhere;
        max-width: 88%;
        line-height: 1.15;
    }

    .banner.animating {
        opacity: 1;
        transform: translate3d(10px, 20px, 0);
    }

    .banner.fading-out {
        opacity: 0;
        transition: opacity 0.5s ease-in-out;
    }

    .banner.elimination {
        background: #222 !important;
    }

    @media (max-width: 640px) {
        .banner {
            font-size: clamp(0.875rem, 3.5vw, 1.75rem);
            min-height: 2.75rem;
            padding: 0.35em 0.75rem;
        }
    }
</style>
