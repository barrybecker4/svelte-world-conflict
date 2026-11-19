<script lang="ts">
    import type { SplashState } from '#lib/game/entities/gameTypes.js';
    import { formatCountdownText, formatMatchClock } from '#lib/client/gameSession/splashSession.js';
    import { RematchActions } from 'shared-ui';

    interface Props {
        gameState: SplashState;
        localSlotIndex: number | null;
        countdownText?: string;
        showResultOverlay?: boolean;
        rematchBusy?: boolean;
        rematchError?: string | null;
        hasRematch?: boolean;
        onRematch?: () => void;
        onJoinRematch?: () => void;
        onHome?: () => void;
    }

    let {
        gameState,
        localSlotIndex: _localSlotIndex,
        countdownText = '',
        showResultOverlay = $bindable(false),
        rematchBusy = false,
        rematchError = null,
        hasRematch = false,
        onRematch,
        onJoinRematch,
        onHome
    }: Props = $props();

    // Refresh clock ~4 Hz while mounted
    let clockNow = $state(Date.now());
    $effect(() => {
        const id = setInterval(() => {
            clockNow = Date.now();
        }, 250);
        return () => clearInterval(id);
    });

    const matchTime = $derived(formatMatchClock(gameState.matchEndsAt, clockNow));
    const countdown = $derived(
        countdownText || formatCountdownText(gameState.phase, gameState.countdownEndsAt, clockNow)
    );

    const winners = $derived(
        gameState.winnerSlotIndices
            .map(idx => gameState.players.find(p => p.slotIndex === idx))
            .filter((p): p is NonNullable<typeof p> => p != null)
    );

    const winnerLabel = $derived.by(() => {
        if (winners.length === 0) return 'Draw!';
        if (winners.length === 1) return `${winners[0]!.name} wins!`;
        return `${winners.map(w => w.name).join(' & ')} tie!`;
    });

    function dismiss() {
        showResultOverlay = false;
    }
</script>

<div class="hud-layer" data-testid="game-hud">
    <div class="hud-panel">
        {#if gameState.phase === 'countdown'}
            <div class="countdown" data-testid="countdown">{countdown}</div>
        {/if}

        <div class="hud-row">
            <span class="label">Time</span>
            <span class="value" data-testid="match-time">{matchTime}</span>
        </div>

        {#if gameState.phase === 'finished' && !showResultOverlay}
            <div class="winner" data-testid="winner-banner">{winnerLabel}</div>
        {/if}
    </div>

    {#if gameState.phase === 'finished' && showResultOverlay}
        <div class="result-overlay" role="presentation" data-testid="result-overlay">
            <div
                class="result-card"
                role="dialog"
                aria-label="Game result"
                onclick={e => e.stopPropagation()}
                onkeydown={e => e.stopPropagation()}
            >
                <h2 data-testid="winner-banner">{winnerLabel}</h2>
                <div class="actions">
                    <RematchActions
                        {hasRematch}
                        {rematchBusy}
                        {rematchError}
                        {onRematch}
                        {onJoinRematch}
                    />
                    {#if onHome}
                        <button type="button" class="secondary-btn" data-testid="result-home" onclick={onHome}>
                            Home
                        </button>
                    {/if}
                    <button type="button" class="secondary-btn" data-testid="result-dismiss" onclick={dismiss}>
                        Close
                    </button>
                </div>
            </div>
        </div>
    {/if}
</div>

<style>
    .hud-layer {
        position: absolute;
        inset: 0;
        z-index: 2;
        pointer-events: none;
    }
    .hud-panel {
        position: absolute;
        top: 0.75rem;
        right: 0.75rem;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        padding: 0.75rem;
        background: rgba(15, 23, 42, 0.85);
        border-radius: 8px;
        font-size: 0.85rem;
        min-width: 10rem;
    }
    .countdown {
        font-size: 2rem;
        font-weight: 700;
        text-align: center;
        color: var(--game-accent);
    }
    .hud-row {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
    }
    .label {
        color: var(--text-secondary);
    }
    .value {
        color: var(--game-accent);
        font-variant-numeric: tabular-nums;
    }
    .winner {
        text-align: center;
        font-weight: 700;
        color: var(--game-accent);
        margin-top: 0.5rem;
    }
    .result-overlay {
        position: fixed;
        inset: 0;
        z-index: 50;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.6);
        pointer-events: auto;
        animation: result-fade-in 0.25s ease;
    }
    .result-card {
        background: #1e293b;
        border: 2px solid var(--game-accent);
        border-radius: 12px;
        padding: 2rem 3rem;
        text-align: center;
        box-shadow: 0 0 40px var(--game-accent-glow);
        animation: result-pop-in 0.35s ease;
        max-width: min(24rem, calc(100vw - 2rem));
    }
    .result-card h2 {
        color: var(--game-accent);
        font-size: 1.75rem;
        margin: 0 0 1rem;
    }
    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        justify-content: center;
        align-items: center;
    }
    .secondary-btn {
        background: transparent;
        border: 1px solid #64748b;
        color: #e2e8f0;
        border-radius: 0.5rem;
        padding: 0.5rem 1rem;
        font-weight: 600;
        cursor: pointer;
    }
    .secondary-btn:hover {
        border-color: #94a3b8;
    }
    @keyframes result-fade-in {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }
    @keyframes result-pop-in {
        from {
            opacity: 0;
            transform: scale(0.92);
        }
        to {
            opacity: 1;
            transform: scale(1);
        }
    }
</style>
