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

    let fadeTimer: ReturnType<typeof setTimeout> | null = null;
    let completeTimer: ReturnType<typeof setTimeout> | null = null;
    let startAnimTimer: ReturnType<typeof setTimeout> | null = null;
    let animationComplete = $state(false);
    let animating = $state(false);
    let fadingOut = $state(false);
    let completedNotified = false;

    const contentKey = $derived(
        type === 'victory'
            ? `victory:${winner === 'DRAWN_GAME' ? 'draw' : (winner && winner !== 'DRAWN_GAME' ? winner.slotIndex : 'none')}`
            : player
              ? `${type}:${player.slotIndex}`
              : ''
    );

    function clearTimers() {
        if (fadeTimer) clearTimeout(fadeTimer);
        if (completeTimer) clearTimeout(completeTimer);
        if (startAnimTimer) clearTimeout(startAnimTimer);
        fadeTimer = null;
        completeTimer = null;
        startAnimTimer = null;
    }

    function notifyComplete() {
        if (completedNotified) return;
        completedNotified = true;
        animationComplete = true;
        onComplete();
    }

    // Restart only when the logical banner identity changes — not when the parent
    // passes a fresh player object each render (that used to clear timers forever
    // and hang movement queues waiting on showOtherPlayerTurnBanner).
    $effect(() => {
        const key = contentKey;
        const bannerDuration = duration;
        if (!key) return;

        completedNotified = false;
        animationComplete = false;
        animating = false;
        fadingOut = false;
        clearTimers();

        startAnimTimer = setTimeout(() => {
            animating = true;
        }, 10);

        if (bannerDuration > 0) {
            const fadeStartMs = Math.max(0, bannerDuration - 500);
            fadeTimer = setTimeout(() => {
                fadingOut = true;
                completeTimer = setTimeout(() => {
                    notifyComplete();
                }, 500);
            }, fadeStartMs);
        }

        return () => {
            clearTimers();
        };
    });

    onDestroy(() => {
        clearTimers();
        // Always resolve waiters (movement queue) even if unmounted mid-banner.
        notifyComplete();
    });

    const playerColor = $derived(
        player?.color ?? (winner && winner !== 'DRAWN_GAME' ? winner.color : undefined) ?? '#60a5fa'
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
            if (type === 'elimination' && player) return `${player.name} has been eliminated!`;
            if (player) return `${player.name}'s turn`;
            return '';
        })()
    );

    function skipBanner() {
        clearTimers();
        notifyComplete();
    }
</script>

{#if isVisible && !animationComplete && contentKey}
    <div class="banner-container" role="status" aria-live="polite">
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
            <button type="button" class="banner-skip" onclick={skipBanner} aria-label="Dismiss turn banner">
                Dismiss
            </button>
        </div>
    </div>
{/if}

<style>
    .banner-container {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        /* Do not cover the board center — Roll Dice lives around mid-viewport.
           A full-bleed hit target here previously intercepted roll clicks. */
        bottom: auto;
        z-index: 1000;
        pointer-events: none;
    }

    .banner {
        position: relative;
        top: 0;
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
        border-top: none;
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
        /* Visual only — gameplay controls underneath must remain clickable.
           Only the explicit Dismiss control receives pointer events. */
        pointer-events: none;
        box-sizing: border-box;

        opacity: 0;
        transform: translate3d(0, -100%, 0);
    }

    .banner-skip {
        pointer-events: auto;
        cursor: pointer;
        margin-left: 0.75rem;
        padding: 0.25rem 0.75rem;
        font-size: clamp(0.75rem, 2vh, 1rem);
        font-weight: 700;
        color: #0f172a;
        background: rgba(255, 255, 255, 0.9);
        border: 2px solid #0f172a;
        border-radius: 0.375rem;
        text-shadow: none;
    }

    .banner-skip:hover {
        background: #fff;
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
        transform: translate3d(0, 0, 0);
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
