<script lang="ts">
    import type { Player } from '$lib/game/entities/gameTypes';
    import TokenIcon from './TokenIcon.svelte';

    interface Props {
        players: Player[];
        isAnimating: (slotIndex: number) => boolean;
        isDiagonalAnimation: (slotIndex: number) => boolean;
        isCurrentPlayer: (slotIndex: number) => boolean;
        getPlayerColorBySlot: (slotIndex: number) => string;
        positionMode?: 'normal' | 'visiting' | 'prison';
    }

    let { players, isAnimating, isDiagonalAnimation, isCurrentPlayer, getPlayerColorBySlot, positionMode = 'normal' }: Props = $props();
</script>

{#if players.length > 0}
    <div class="players-on-space" class:visiting={positionMode === 'visiting'} class:prison={positionMode === 'prison'}>
        {#each players as player (player.slotIndex)}
            <div
                class="player-token-wrapper"
                class:animating={isAnimating(player.slotIndex)}
                class:diagonal={isDiagonalAnimation(player.slotIndex)}
                class:current-player={isCurrentPlayer(player.slotIndex)}
                style={isCurrentPlayer(player.slotIndex) ? `--player-color: ${getPlayerColorBySlot(player.slotIndex)}` : ''}
                title={player.name}
            >
                <TokenIcon token={player.token} slotIndex={player.slotIndex} size="clamp(0.4em, min(2.5vw, 2.5vh), 5em)" />
            </div>
        {/each}
    </div>
{/if}

<style>
    .players-on-space {
        display: flex;
        gap: clamp(0em, 0.1em, 0.4em);
        flex-wrap: wrap;
    }

    .player-token-wrapper {
        display: flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.3s ease-out, opacity 0.2s ease;
        position: relative;
        margin: clamp(-4em, -0.2em, 0.6em);  /* Negative margin on container */
        z-index: 20;
    }

    .player-token-wrapper.animating {
        animation: pieceMove 0.3s ease-out;
        z-index: 100;
        position: relative;
    }

    .player-token-wrapper.diagonal {
        animation: pieceMoveDiagonal 1.5s ease-in-out;
        z-index: 100;
    }

    .player-token-wrapper.current-player {
        animation: pulseGlow 2s ease-in-out infinite;
        z-index: 50;
    }

    @keyframes pieceMove {
        0% {
            opacity: 0.8;
            transform: scale(1.1) translateY(-5px);
            filter: brightness(1.3) drop-shadow(0 0 8px currentColor);
        }
        50% {
            opacity: 1;
            transform: scale(1.2) translateY(-8px);
            filter: brightness(1.5) drop-shadow(0 0 12px currentColor);
        }
        100% {
            opacity: 1;
            transform: scale(1) translateY(0);
            filter: brightness(1);
        }
    }

    @keyframes pieceMoveDiagonal {
        0% {
            opacity: 0.8;
            transform: scale(1) rotate(0deg) translateY(0);
            filter: brightness(1.2);
        }
        25% {
            opacity: 1;
            transform: scale(1.4) rotate(90deg) translateY(-30px);
            filter: brightness(1.6) drop-shadow(0 0 15px currentColor);
        }
        50% {
            transform: scale(1.5) rotate(180deg) translateY(-40px);
            filter: brightness(1.8) drop-shadow(0 0 20px currentColor);
        }
        75% {
            opacity: 1;
            transform: scale(1.4) rotate(270deg) translateY(-30px);
            filter: brightness(1.6) drop-shadow(0 0 15px currentColor);
        }
        100% {
            opacity: 1;
            transform: scale(1) rotate(360deg) translateY(0);
            filter: brightness(1);
        }
    }

    @keyframes pulseGlow {
        0%, 100% {
            filter: drop-shadow(0 0 6px currentColor) drop-shadow(0 0 12px currentColor);
            transform: scale(1);
        }
        50% {
            filter: drop-shadow(0 0 12px currentColor) drop-shadow(0 0 20px currentColor) drop-shadow(0 0 30px currentColor);
            transform: scale(1.15);
        }
    }

    /* Apply player color to glow effect */
    .player-token-wrapper.current-player {
        color: var(--player-color, currentColor);
    }
</style>

