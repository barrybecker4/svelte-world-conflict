<script lang="ts">
    interface Props {
        isPlayerInJail: boolean;
        jailStatus: { canPay: boolean } | null;
        canAffordJailFine: boolean;
        hasGetOutOfJailCard: boolean;
        isProcessingDice: boolean;
        hasPendingAction: boolean;
        onJailAction: ((action: 'pay' | 'use-card' | 'roll-doubles') => void) | null;
    }

    let {
        isPlayerInJail,
        jailStatus,
        canAffordJailFine,
        hasGetOutOfJailCard,
        isProcessingDice,
        hasPendingAction,
        onJailAction
    }: Props = $props();
</script>

{#if isPlayerInJail && onJailAction}
    <div class="jail-actions">
        <button
            class="game-button game-button-primary"
            onclick={() => onJailAction?.('roll-doubles')}
            disabled={isProcessingDice || hasPendingAction}
        >
            Try to Roll Doubles
        </button>
        {#if jailStatus?.canPay && canAffordJailFine}
            <button
                class="game-button game-button-primary"
                onclick={() => onJailAction?.('pay')}
                disabled={isProcessingDice || hasPendingAction}
            >
                Pay $50 to Get Out
            </button>
        {/if}
        {#if hasGetOutOfJailCard}
            <button
                class="game-button game-button-primary"
                onclick={() => onJailAction?.('use-card')}
                disabled={isProcessingDice || hasPendingAction}
            >
                Use Get Out of Jail Card
            </button>
        {/if}
    </div>
{/if}

<style>
    .jail-actions {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        width: 100%;
        align-items: center;
    }

    .game-button {
        padding: 0.4rem 0.6rem;
        border-radius: 0.375rem;
        font-weight: 600;
        font-size: clamp(0.6rem, 1.1vmin, 0.9rem);
        cursor: pointer;
        border: none;
        transition: all 0.2s;
        text-shadow: none;
    }

    .game-button-primary {
        background-color: #2563eb;
        color: white;
    }

    .game-button-primary:hover {
        background-color: #1d4ed8;
        transform: translateY(-1px);
        box-shadow: 0 4px 8px rgba(37, 99, 235, 0.4);
    }

    .game-button-primary:active {
        transform: translateY(0);
    }

    .game-button-primary:disabled,
    .game-button-primary.disabled {
        background-color: #475569;
        color: #94a3b8;
        cursor: not-allowed;
        opacity: 0.6;
    }

    .game-button-primary:disabled:hover,
    .game-button-primary.disabled:hover {
        background-color: #475569;
        transform: none;
        box-shadow: none;
    }
</style>
