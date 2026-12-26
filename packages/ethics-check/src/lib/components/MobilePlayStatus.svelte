<script lang="ts">
    import { formatPhaseSeconds, PHASE_LABELS } from '#lib/game/phaseLabels.js';
    import type { GameRecord } from '#lib/game/types.js';

    interface Props {
        game: GameRecord;
        isGameOver?: boolean;
    }

    let { game, isGameOver = false }: Props = $props();

    let now = $state(Date.now());

    $effect(() => {
        const id = setInterval(() => {
            now = Date.now();
        }, 250);
        return () => clearInterval(id);
    });

    const cs = $derived(game.ethicsState);
    const timerActive = $derived(!isGameOver && cs.phaseEndsAt > 0);
    const secondsLeft = $derived(timerActive ? Math.max(0, Math.ceil((cs.phaseEndsAt - now) / 1000)) : 0);
    const askingName = $derived(game.players.find(p => p.slotIndex === cs.askingSlot)?.name ?? `P${cs.askingSlot}`);
    const winnerName = $derived(
        cs.winnerSlot === null
            ? null
            : (game.players.find(p => p.slotIndex === cs.winnerSlot)?.name ?? `P${cs.winnerSlot}`)
    );
</script>

<div class="mobile-status" data-testid="mobile-play-status" role="status">
    <span class="phase" data-testid="mobile-phase">{PHASE_LABELS[cs.phase]}</span>
    {#if isGameOver}
        <span class="result" data-testid="mobile-game-over">
            {#if cs.endedByLeave || !winnerName}
                No winner
            {:else}
                {winnerName} wins
            {/if}
        </span>
    {:else if timerActive}
        <span class="timer" class:urgent={secondsLeft <= 10} data-testid="mobile-timer">
            {formatPhaseSeconds(secondsLeft)}
        </span>
        <span class="asking" data-testid="mobile-asking">{askingName}</span>
    {/if}
</div>

<style>
    .mobile-status {
        display: none;
        align-items: center;
        gap: 0.65rem;
        min-height: 2rem;
        padding: 0.35rem calc(0.75rem + env(safe-area-inset-right, 0px)) 0.35rem
            calc(0.75rem + env(safe-area-inset-left, 0px));
        background: color-mix(in srgb, #18181b 92%, var(--game-accent, #f59e0b));
        border-bottom: 1px solid #3f3f46;
        color: #e4e4e7;
        font-size: 0.85rem;
        font-variant-numeric: tabular-nums;
        box-sizing: border-box;
        flex-shrink: 0;
    }

    .phase {
        font-weight: 700;
        color: #fafafa;
    }

    .timer {
        margin-left: auto;
        font-weight: 700;
        color: #fef3c7;
    }

    .timer.urgent {
        color: #f87171;
    }

    .asking {
        max-width: 40%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: #a1a1aa;
    }

    .result {
        margin-left: auto;
        font-weight: 700;
        color: #bbf7d0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    @media (max-width: 1024px) {
        .mobile-status {
            display: flex;
        }
    }
</style>
