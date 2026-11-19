<script lang="ts">
    import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
    import { resultHeadline } from '#lib/game/ui/battleResults.js';
    import BattleResultsTable from './BattleResultsTable.svelte';
    import { RematchActions } from 'shared-ui';

    interface Props {
        gameState: WarfrontState;
        localSlotIndex: number | null;
        localWon: boolean;
        winnerName: string | undefined;
        rematchBusy?: boolean;
        rematchError?: string | null;
        hasRematch?: boolean;
        onRematch?: () => void;
        onJoinRematch?: () => void;
        onClose: () => void;
    }

    let {
        gameState,
        localSlotIndex,
        localWon,
        winnerName,
        rematchBusy = false,
        rematchError = null,
        hasRematch = false,
        onRematch,
        onJoinRematch,
        onClose
    }: Props = $props();

    const localPlayer = $derived(
        localSlotIndex === null ? undefined : gameState.players.find(p => p.slotIndex === localSlotIndex)
    );
    const headline = $derived(
        resultHeadline(localSlotIndex, localWon, gameState.endReason, {
            matchMode: gameState.gameplaySettings.matchMode,
            finishPlace: localPlayer?.finishPlace
        })
    );
    const idleTimeout = $derived(gameState.endReason === 'idle_timeout');
</script>

<div class="result-overlay" data-testid="result-overlay">
    <div class="result-card" role="dialog" aria-label="Battle result">
        <h2 class:victory={localWon && !idleTimeout}>{headline}</h2>
        {#if winnerName && !idleTimeout}
            <p class="winner-line" data-testid="result-winner">
                {winnerName} conquered the battlefield.
            </p>
        {/if}
        <BattleResultsTable {gameState} {localSlotIndex} />
        <div class="actions">
            <RematchActions
                {hasRematch}
                {rematchBusy}
                {rematchError}
                {onRematch}
                {onJoinRematch}
            />
            <button class="result-btn" onclick={onClose} data-testid="result-close">
                Close
            </button>
        </div>
    </div>
</div>

<style>
    .result-overlay {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(2, 6, 14, 0.55);
        z-index: 30;
    }
    .result-card {
        background: rgba(9, 13, 22, 0.95);
        border: 1px solid #33415c;
        border-radius: 14px;
        padding: 1.5rem 1.75rem;
        text-align: center;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        width: min(44rem, calc(100vw - 2rem));
        max-height: min(90dvh, 40rem);
        overflow: auto;
    }
    .result-card h2 {
        margin: 0;
        font-size: 2.2rem;
        color: #f87171;
    }
    .result-card h2.victory {
        color: #4ade80;
    }
    .result-card p {
        margin: 0;
        color: #94a3b8;
    }
    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        justify-content: center;
        align-items: center;
        margin-top: 0.25rem;
    }
    .result-btn {
        padding: 0.6rem 1.4rem;
        border-radius: 8px;
        border: 1px solid #38bdf8;
        background: #0c4a6e;
        color: #e0f2fe;
        font-weight: 600;
        cursor: pointer;
        min-height: 44px;
    }
    .result-btn:hover {
        background: #075985;
    }
    .result-btn:focus-visible {
        outline: 2px solid var(--game-accent, #38bdf8);
        outline-offset: 2px;
    }
</style>
