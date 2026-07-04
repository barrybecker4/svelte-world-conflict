<script lang="ts">
    import { Button } from 'shared-ui';
    import GameModal from './GameModal.svelte';
    import type { Player } from '$lib/game/entities/gameTypes';
    import { useAudio, SOUNDS } from '$lib/client/audio';
    import TokenIcon from '../board/TokenIcon.svelte';
    import { parseLogMessageWithTokens } from '$lib/utils/logMessageUtils';

    interface Props {
        isOpen: boolean;
        eliminatedPlayer: Player | null;
        bankruptcyMessage?: string | null;
        onClose: () => void;
    }

    let { isOpen, eliminatedPlayer, bankruptcyMessage = null, onClose }: Props = $props();

    const { playSound } = useAudio();

    $effect(() => {
        if (isOpen && eliminatedPlayer) {
            playSound(SOUNDS.GAME_LOST);
        }
    });

    function handleClose() {
        onClose();
    }
</script>

<GameModal {isOpen} title="" onclose={handleClose} showCloseButton={false} width="500px">
    {#snippet children()}
        <div class="elimination-content">
            <div class="elimination-header">
                <div class="skull-icon">💀</div>
                <h1 class="elimination-title">BANKRUPTCY</h1>
                <div class="elimination-subtitle">
                    Player Eliminated
                </div>
            </div>

            {#if eliminatedPlayer}
                <div class="eliminated-info">
                    <div class="eliminated-name">
                        <TokenIcon token={eliminatedPlayer.token} slotIndex={eliminatedPlayer.slotIndex} size="2rem" />
                        <span>{eliminatedPlayer.name}</span>
                    </div>
                    <div class="eliminated-message">
                        {#if bankruptcyMessage}
                            {#each parseLogMessageWithTokens(bankruptcyMessage) as segment}
                                {#if typeof segment === 'string'}
                                    {@html segment}
                                {:else}
                                    <span class="inline-token">
                                        <TokenIcon
                                            token={eliminatedPlayer.token}
                                            slotIndex={segment.slot}
                                            size="1.1em"
                                        />
                                    </span>
                                {/if}
                            {/each}
                        {:else}
                            <strong>{eliminatedPlayer.name}</strong> has been eliminated by bankruptcy.
                        {/if}
                    </div>
                </div>
            {/if}

            <div class="elimination-footer-text">
                All assets have been returned to the bank.
            </div>
        </div>
    {/snippet}

    {#snippet footer()}
        <Button variant="primary" onclick={handleClose}>
            Close
        </Button>
    {/snippet}
</GameModal>

<style>
    .elimination-content {
        padding: 2rem 1rem;
        text-align: center;
        position: relative;
        overflow: hidden;
        min-height: 250px;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
    }

    .elimination-header {
        margin-bottom: 2rem;
        animation: elimination-entrance 0.8s ease-out;
    }

    @keyframes elimination-entrance {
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

    .skull-icon {
        font-size: 4rem;
        margin-bottom: 1rem;
        animation: skull-shake 0.5s ease-in-out;
    }

    @keyframes skull-shake {
        0%, 100% {
            transform: translateX(0);
        }
        25% {
            transform: translateX(-5px) rotate(-5deg);
        }
        75% {
            transform: translateX(5px) rotate(5deg);
        }
    }

    .elimination-title {
        font-size: 2.5rem;
        font-weight: 900;
        color: #ef4444;
        margin: 0 0 0.5rem 0;
        text-shadow: 0 0 20px rgba(239, 68, 68, 0.5);
        animation: title-pulse 2s ease-in-out infinite;
    }

    @keyframes title-pulse {
        0%, 100% {
            filter: drop-shadow(0 0 10px rgba(239, 68, 68, 0.5));
        }
        50% {
            filter: drop-shadow(0 0 20px rgba(239, 68, 68, 0.8));
        }
    }

    .elimination-subtitle {
        font-size: 1.25rem;
        color: #cbd5e1;
        font-weight: 600;
        margin-top: 0.5rem;
    }

    .eliminated-info {
        margin: 2rem 0;
        padding: 1.5rem;
        background: linear-gradient(135deg, rgba(239, 68, 68, 0.1) 0%, rgba(185, 28, 28, 0.1) 100%);
        border-radius: 1rem;
        border: 2px solid rgba(239, 68, 68, 0.3);
        animation: eliminated-pulse 2s ease-in-out infinite;
    }

    @keyframes eliminated-pulse {
        0%, 100% {
            box-shadow: 0 0 20px rgba(239, 68, 68, 0.3);
        }
        50% {
            box-shadow: 0 0 40px rgba(239, 68, 68, 0.6);
        }
    }

    .eliminated-name {
        font-size: 1.75rem;
        font-weight: 900;
        color: #f87171;
        margin-bottom: 0.5rem;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.75rem;
    }

    .eliminated-message {
        font-size: 1.1rem;
        color: #e2e8f0;
        line-height: 1.6;
    }

    .eliminated-message strong {
        font-weight: 700;
        color: #f87171;
    }

    .eliminated-message .inline-token {
        display: inline-flex;
        vertical-align: middle;
        margin: 0 0.15em;
    }

    .elimination-footer-text {
        margin-top: 1.5rem;
        font-size: 1rem;
        color: #94a3b8;
        font-style: italic;
        animation: footer-fade-in 1s ease-out 0.5s both;
    }

    @keyframes footer-fade-in {
        from {
            opacity: 0;
            transform: translateY(20px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }
</style>
