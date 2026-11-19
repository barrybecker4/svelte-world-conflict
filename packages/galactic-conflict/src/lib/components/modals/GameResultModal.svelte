<script lang="ts">
    import { Button, Modal, RematchActions } from 'shared-ui';
    import { useDraggableModal } from 'shared-ui';
    import type { GalacticGameStateData } from '#lib/game/entities/gameTypes.js';

    interface Props {
        isOpen: boolean;
        gameState: GalacticGameStateData;
        currentPlayerId: number | null;
        rematchBusy?: boolean;
        rematchError?: string | null;
        hasRematch?: boolean;
        onclose: () => void;
        onRematch?: () => void;
        onJoinRematch?: () => void;
    }

    let {
        isOpen,
        gameState,
        currentPlayerId,
        rematchBusy = false,
        rematchError = null,
        hasRematch = false,
        onclose,
        onRematch,
        onJoinRematch
    }: Props = $props();

    let modalWrapper = $state<HTMLDivElement | undefined>(undefined);

    useDraggableModal(
        () => isOpen,
        () =>
            modalWrapper
                ? {
                      wrapper: modalWrapper,
                      header: modalWrapper.querySelector('.modal-header-section')
                  }
                : null
    );

    const isWinner = $derived(
        gameState.endResult !== 'DRAWN_GAME' &&
            gameState.endResult !== null &&
            typeof gameState.endResult === 'object' &&
            gameState.endResult.slotIndex === currentPlayerId
    );
    const isDraw = $derived(gameState.endResult === 'DRAWN_GAME');

    const title = $derived(isDraw ? 'Draw!' : isWinner ? 'Victory!' : 'Defeat');
</script>

<Modal {isOpen} {title} {onclose} width="380px" customClass="game-result-modal" bind:wrapper={modalWrapper}>
    <div
        class="game-result-content"
        class:victory={isWinner}
        class:defeat={!isWinner && !isDraw}
        class:draw={isDraw}
        data-testid="game-result"
    >
        <div class="result-icon" aria-hidden="true">
            {#if isDraw}
                <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                >
                    <circle cx="12" cy="12" r="10" />
                    <circle cx="12" cy="12" r="6" />
                    <circle cx="12" cy="12" r="2" />
                </svg>
            {:else if isWinner}
                <span class="result-emoji" aria-hidden="true">🏆</span>
            {:else}
                <span class="result-emoji" aria-hidden="true">💀</span>
            {/if}
        </div>
        {#if isDraw}
            <p class="result-text draw">The game ended in a draw!</p>
        {:else if isWinner}
            <p class="result-text winner">Congratulations! You have conquered the galaxy!</p>
        {:else if gameState.endResult && typeof gameState.endResult === 'object'}
            <p class="result-text loser">
                <span class="winner-name" style="color: {gameState.endResult.color}">
                    {gameState.endResult.name}
                </span>
                has conquered the galaxy!
            </p>
        {/if}

        <div class="actions">
            <RematchActions
                {hasRematch}
                {rematchBusy}
                {rematchError}
                {onRematch}
                {onJoinRematch}
            />
            <Button variant="ghost" size="md" onclick={onclose} data-testid="game-result-close">
                Close
            </Button>
        </div>
    </div>
</Modal>

<style>
    /* Header: title and close button on one line, vertically aligned */
    :global(.game-result-modal .modal-header-section) {
        padding: 8px 16px !important;
        display: flex !important;
        flex-direction: row !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 8px !important;
        cursor: move;
        user-select: none;
    }

    :global(.game-result-modal .modal-header-section .section-header) {
        margin-bottom: 0 !important;
        min-height: auto !important;
        display: flex !important;
        align-items: center !important;
        flex: 0 0 auto !important;
    }

    :global(.game-result-modal .modal-header-section .section-title) {
        font-size: 1.25rem !important;
        line-height: 1.2 !important;
        margin: 0 !important;
    }

    :global(.game-result-modal .modal-header-section .section-content) {
        display: none !important;
    }

    :global(.game-result-modal .modal-header-section .section-actions) {
        margin-top: 0 !important;
        margin-left: auto !important;
        display: flex !important;
        align-items: center !important;
        flex: 0 0 auto !important;
    }

    .game-result-content {
        text-align: center;
        padding: 1.25rem 1.5rem 1.5rem;
        border-radius: 8px;
        border: 1px solid rgba(168, 85, 247, 0.4);
        background: rgba(168, 85, 247, 0.2);
        animation: slideIn 0.5s ease-out;
    }

    .game-result-content.victory {
        background: rgba(34, 197, 94, 0.15);
        border-color: rgba(34, 197, 94, 0.4);
    }

    .game-result-content.defeat {
        background: rgba(239, 68, 68, 0.15);
        border-color: rgba(239, 68, 68, 0.4);
    }

    .game-result-content.draw {
        background: rgba(251, 191, 36, 0.15);
        border-color: rgba(251, 191, 36, 0.4);
    }

    @keyframes slideIn {
        0% {
            opacity: 0;
            transform: translateY(-10px);
        }
        100% {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .result-icon {
        width: 56px;
        height: 56px;
        margin: 0 auto 1rem;
        color: #e5e7eb;
    }

    .game-result-content.victory .result-icon {
        color: #22c55e;
    }

    .game-result-content.defeat .result-icon {
        color: #f87171;
    }

    .game-result-content.draw .result-icon {
        color: #fbbf24;
    }

    .result-icon svg {
        width: 100%;
        height: 100%;
    }

    .result-emoji {
        font-size: 3rem;
        line-height: 1;
        display: block;
    }

    .result-text {
        font-size: 1rem;
        font-weight: normal;
        margin: 0;
        line-height: 1.5;
        color: #d1d5db;
    }

    .result-text.winner {
        color: #22c55e;
    }

    .result-text.loser {
        color: #e5e7eb;
    }

    .result-text.draw {
        color: #fbbf24;
    }

    .winner-name {
        font-weight: bold;
        text-shadow: 0 0 8px currentColor;
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 0.5rem;
        margin-top: 1.25rem;
    }
</style>
