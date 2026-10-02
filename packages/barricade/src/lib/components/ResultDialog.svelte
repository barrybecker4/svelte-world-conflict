<script lang="ts">
    import { RematchActions } from 'shared-ui';

    interface Props {
        winnerName: string;
        localWon: boolean;
        hasRematch?: boolean;
        rematchBusy?: boolean;
        rematchError?: string | null;
        onRematch?: () => void;
        onJoinRematch?: () => void;
        onClose: () => void;
    }

    let {
        winnerName,
        localWon,
        hasRematch = false,
        rematchBusy = false,
        rematchError = null,
        onRematch,
        onJoinRematch,
        onClose
    }: Props = $props();
</script>

<div class="result-overlay" data-testid="result-overlay">
    <div
        class="result-card"
        role="dialog"
        aria-modal="true"
        aria-label="Game over"
        tabindex="-1"
        onkeydown={event => event.stopPropagation()}
    >
        <h2 class:victory={localWon}>{localWon ? 'Victory' : 'Defeat'}</h2>
        <p class="winner-line" data-testid="result-winner">{winnerName} wins</p>
        <div class="actions">
            <RematchActions
                {hasRematch}
                {rematchBusy}
                {rematchError}
                {onRematch}
                {onJoinRematch}
            />
            <button type="button" class="result-btn" onclick={onClose} data-testid="result-close">Close</button>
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
        padding: 1rem;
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
        width: min(28rem, 100%);
    }
    .result-card h2 {
        margin: 0;
        font-size: 2.2rem;
        color: #f87171;
    }
    .result-card h2.victory {
        color: #4ade80;
    }
    .winner-line {
        margin: 0;
        color: #e2e8f0;
        font-size: 1.15rem;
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
        border: 1px solid #d97706;
        background: #78350f;
        color: #fef3c7;
        font-weight: 600;
        cursor: pointer;
        min-height: 44px;
    }
    .result-btn:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 2px;
    }
</style>
