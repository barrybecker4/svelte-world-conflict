<script lang="ts">
    import { Button } from 'shared-ui';
    import GameModal from './GameModal.svelte';
    import type { Player } from '#lib/game/entities/gameTypes.js';
    import { useAudio, SOUNDS } from '#lib/client/audio/index.js';

    interface Props {
        isOpen: boolean;
        winner: Player | null;
        isCurrentPlayer: boolean;
        onClose: () => void;
    }

    let { isOpen, winner, isCurrentPlayer, onClose }: Props = $props();

    const { playSound } = useAudio();
    let showConfetti = $state(false);

    $effect(() => {
        if (isOpen && winner) {
            // Play victory sound if current player won, otherwise play loss sound
            if (isCurrentPlayer) {
                playSound(SOUNDS.GAME_WON);
                // Show confetti only for current player's victory
                setTimeout(() => {
                    showConfetti = true;
                }, 300);
            } else {
                playSound(SOUNDS.GAME_LOST);
            }
        } else {
            showConfetti = false;
        }
    });

    function handleClose() {
        showConfetti = false;
        onClose();
    }
</script>

<GameModal {isOpen} title="" onclose={handleClose} showCloseButton={false} width="600px">
    {#snippet children()}
        <div class="victory-content">
            {#if showConfetti}
                <div class="confetti-container">
                    {#each Array(50) as _}
                        <div
                            class="confetti"
                            style="--delay: {Math.random() * 2}s; --x: {Math.random() * 100}%; --color: {[
                                '#ff6b6b',
                                '#4ecdc4',
                                '#ffe66d',
                                '#95e1d3',
                                '#f38181',
                                '#aa96da',
                                '#fcbad3',
                                '#a8e6cf'
                            ][Math.floor(Math.random() * 8)]}"
                        ></div>
                    {/each}
                </div>
            {/if}

            <div class="victory-header">
                <div class="trophy-icon">🏆</div>
                <h1 class="victory-title">{isCurrentPlayer ? 'VICTORY!' : 'GAME OVER'}</h1>
                <div class="victory-subtitle">
                    {isCurrentPlayer ? 'You are the Last Player Standing' : 'You Lost'}
                </div>
            </div>

            {#if winner}
                <div class="winner-info">
                    <div class="winner-name">{winner.name}</div>
                    <div class="winner-message">
                        {#if isCurrentPlayer}
                            All other players have gone bankrupt. You have conquered the galaxy!
                        {:else}
                            <strong>{winner.name.toLowerCase()}</strong> has conquered the galaxy. All other players have
                            gone bankrupt.
                        {/if}
                    </div>
                </div>
            {/if}

            {#if isCurrentPlayer}
                <div class="celebration-text">
                    <div class="celebration-line">🎉 Congratulations! 🎉</div>
                    <div class="celebration-line">You've proven yourself the ultimate galactic tycoon!</div>
                </div>
            {/if}
        </div>
    {/snippet}

    {#snippet footer()}
        <Button variant="primary" onclick={handleClose}>
            {isCurrentPlayer ? 'Celebrate Victory!' : 'Close'}
        </Button>
    {/snippet}
</GameModal>

<style>
    .victory-content {
        padding: 2rem 1rem;
        text-align: center;
        position: relative;
        overflow: hidden;
        min-height: 300px;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
    }

    .confetti-container {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        pointer-events: none;
        overflow: hidden;
    }

    .confetti {
        position: absolute;
        width: 10px;
        height: 10px;
        background-color: var(--color);
        top: -10px;
        left: var(--x);
        animation: confetti-fall 3s ease-out forwards;
        animation-delay: var(--delay);
        opacity: 0.9;
    }

    @keyframes confetti-fall {
        0% {
            transform: translateY(0) rotate(0deg);
            opacity: 1;
        }
        100% {
            transform: translateY(400px) rotate(720deg);
            opacity: 0;
        }
    }

    .victory-header {
        margin-bottom: 2rem;
        animation: victory-entrance 0.8s ease-out;
    }

    @keyframes victory-entrance {
        0% {
            transform: scale(0.5);
            opacity: 0;
        }
        50% {
            transform: scale(1.1);
        }
        100% {
            transform: scale(1);
            opacity: 1;
        }
    }

    .trophy-icon {
        font-size: 5rem;
        margin-bottom: 1rem;
        animation: trophy-bounce 2s ease-in-out infinite;
    }

    @keyframes trophy-bounce {
        0%,
        100% {
            transform: translateY(0) rotate(0deg);
        }
        25% {
            transform: translateY(-10px) rotate(-5deg);
        }
        75% {
            transform: translateY(-10px) rotate(5deg);
        }
    }

    .victory-title {
        font-size: 3rem;
        font-weight: 900;
        background: linear-gradient(135deg, #fbbf24 0%, #f59e0b 50%, #d97706 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
        margin: 0 0 0.5rem 0;
        text-shadow: 0 0 30px rgba(251, 191, 36, 0.5);
        animation: title-glow 2s ease-in-out infinite;
    }

    @keyframes title-glow {
        0%,
        100% {
            filter: drop-shadow(0 0 10px rgba(251, 191, 36, 0.5));
        }
        50% {
            filter: drop-shadow(0 0 20px rgba(251, 191, 36, 0.8));
        }
    }

    .victory-subtitle {
        font-size: 1.25rem;
        color: #cbd5e1;
        font-weight: 600;
        margin-top: 0.5rem;
    }

    .winner-info {
        margin: 2rem 0;
        padding: 1.5rem;
        background: linear-gradient(135deg, rgba(59, 130, 246, 0.1) 0%, rgba(147, 51, 234, 0.1) 100%);
        border-radius: 1rem;
        border: 2px solid rgba(59, 130, 246, 0.3);
        animation: winner-pulse 2s ease-in-out infinite;
    }

    @keyframes winner-pulse {
        0%,
        100% {
            box-shadow: 0 0 20px rgba(59, 130, 246, 0.3);
        }
        50% {
            box-shadow: 0 0 40px rgba(59, 130, 246, 0.6);
        }
    }

    .winner-name {
        font-size: 2rem;
        font-weight: 900;
        color: #60a5fa;
        margin-bottom: 0.5rem;
        text-transform: uppercase;
        letter-spacing: 0.1em;
    }

    .winner-message {
        font-size: 1.1rem;
        color: #e2e8f0;
        line-height: 1.6;
    }

    .winner-message strong {
        font-weight: 700;
        color: #60a5fa;
    }

    .celebration-text {
        margin-top: 1.5rem;
        animation: celebration-fade-in 1s ease-out 0.5s both;
    }

    @keyframes celebration-fade-in {
        from {
            opacity: 0;
            transform: translateY(20px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .celebration-line {
        font-size: 1.2rem;
        color: #fbbf24;
        font-weight: 600;
        margin: 0.5rem 0;
    }
</style>
