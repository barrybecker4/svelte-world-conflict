<script lang="ts" module>
    export interface TurnBannerPlayer {
        name: string;
        slotIndex: number;
        color?: string;
    }
</script>

<script lang="ts">
    import { onDestroy } from 'svelte';
    import type { Snippet } from 'svelte';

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

        timer = setTimeout(() => {
            fadingOut = true;
            setTimeout(() => {
                animationComplete = true;
                onComplete();
            }, 500);
        }, duration - 500);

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
                {@render prefix()}
            {/if}
            {resolvedBannerText}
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
        left: -2.5%;
        height: 10.8%;
        width: 105%;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        padding-right: 10%;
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

        opacity: 0;
        transform: translate3d(10px, -20px, 0);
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
            font-size: clamp(1rem, 4vh, 3rem);
            height: 8%;
        }
    }
</style>
