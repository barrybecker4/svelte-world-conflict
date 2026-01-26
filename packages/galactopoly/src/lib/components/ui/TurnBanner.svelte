<script lang="ts">
    import { onMount } from 'svelte';
    import type { Player } from '$lib/game/entities/gameTypes';
    import { getPlayerColor } from '$lib/game/constants/playerConfigs';
    import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import { logger } from 'multiplayer-framework/shared';

    let { player = null, isVisible = true, onComplete = () => {} }: {
        player?: Player | null;
        isVisible?: boolean;
        onComplete?: () => void;
    } = $props();

    let animationComplete = $state(false);
    let timer: ReturnType<typeof setTimeout> | null = null;
    let animating = $state(false);
    let fadingOut = $state(false);

    $effect(() => {
        if (player) {
            animationComplete = false;
            animating = false;
            fadingOut = false;

            // Play turn start sound
            audioSystem.playSound(SOUNDS.TURN_START).catch(err => {
                logger.warn('Failed to play turn start sound:', err);
            });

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
            }, GALACTOPOLY_CONSTANTS.BANNER_TIME - 500);
        }
    });

    onMount(() => {
        return () => {
            if (timer) {
                clearTimeout(timer);
            }
        };
    });

    const playerColor = $derived(player ? getPlayerColor(player.slotIndex) : '#60a5fa');
    const bannerText = $derived(player ? `${player.name}'s turn` : '');

    function skipBanner() {
        if (timer) {
            clearTimeout(timer);
        }
        animationComplete = true;
        onComplete();
    }
</script>

{#if isVisible && !animationComplete && player}
    <div
        class="banner-container"
        onclick={skipBanner}
        onkeydown={e => e.key === 'Enter' && skipBanner()}
        role="button"
        tabindex="0"
    >
        <div
            class="banner"
            class:animating
            class:fading-out={fadingOut}
            style="background: {playerColor};"
        >
            {bannerText}
        </div>
    </div>
{/if}

<style>
    .banner-container {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        display: flex;
        justify-content: center;
        align-items: center;
        z-index: 1000;
        padding: 2rem;
        pointer-events: auto;
    }

    .banner {
        padding: 1.5rem 3rem;
        border-radius: 0.5rem;
        font-size: 2rem;
        font-weight: 700;
        color: white;
        text-align: center;
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.5);
        opacity: 0;
        transform: translateY(-20px);
        transition: opacity 0.3s ease, transform 0.3s ease;
    }

    .banner.animating {
        opacity: 1;
        transform: translateY(0);
    }

    .banner.fading-out {
        opacity: 0;
        transform: translateY(-20px);
    }
</style>

