<script lang="ts">
    import type { SnakeState } from '$lib/game/entities/gameTypes';
    import { lengthInWidths } from '$lib/game/settings/resolveSettings';
    import { buildLeaderboard } from '$lib/game/ui/leaderboard';

    interface Props {
        state: SnakeState;
        localSlotIndex?: number | null;
        showResultOverlay?: boolean;
    }

    let { state, localSlotIndex = null, showResultOverlay = $bindable(false) }: Props = $props();

    const winners = $derived(
        (state.matchWinnerIds ?? [])
            .map(id => state.players.find(p => p.slotIndex === id))
            .filter(Boolean)
    );

    const thickness = $derived(state.gameplaySettings.snakeThickness);
    const standings = $derived(buildLeaderboard(state));
    const winnerSlots = $derived(new Set(state.matchWinnerIds ?? []));
</script>

<div class="hud" data-testid="game-hud">
    <div class="hud-left">
        Round {state.roundNumber}/{state.totalRounds}
        {#if state.gameplaySettings.wrapBoard}
            <span class="wrap-badge" data-testid="wrap-mode-badge">Wrap</span>
        {/if}
        {#if state.phase === 'interstitial'}
            <span class="muted">
                {#if state.roundWinnerId !== undefined}
                    — {state.players.find(p => p.slotIndex === state.roundWinnerId)?.name ?? 'Someone'} wins round
                {:else}
                    — Round draw
                {/if}
            </span>
        {/if}
    </div>
    <div class="hud-right">
        {#each state.players as player (player.slotIndex)}
            {@const snake = state.snakes[player.slotIndex]}
            {@const isLocal = localSlotIndex !== null && player.slotIndex === localSlotIndex}
            <span
                class="pill"
                class:local={isLocal}
                style="--c: {player.color}"
                data-testid={isLocal ? 'local-player-pill' : undefined}
            >
                {#if isLocal}<span class="you-label">YOU</span>{/if}
                {player.name}
                {Math.round(lengthInWidths(snake?.length ?? 0, thickness) * 10) / 10}
                · W{state.roundWins[player.slotIndex] ?? 0}
            </span>
        {/each}
    </div>
</div>

{#if state.phase === 'finished' && showResultOverlay}
    <div
        class="overlay"
        role="button"
        tabindex="0"
        aria-label="Dismiss result"
        onclick={() => (showResultOverlay = false)}
        onkeydown={e => (e.key === 'Enter' || e.key === ' ' ? (showResultOverlay = false) : null)}
    >
        <div class="result-card" data-testid="match-result-dialog">
            {#if state.endReason === 'idle_timeout'}
                <h2>Game ended — players were idle</h2>
            {:else if winners.length === 1}
                <h2>{winners[0]!.name} wins the match!</h2>
            {:else if winners.length > 1}
                <h2>Shared victory: {winners.map(w => w!.name).join(', ')}</h2>
            {:else}
                <h2>Match over</h2>
            {/if}

            <ol class="result-leaderboard" aria-label="Match leaderboard">
                {#each standings as row, index (row.slotIndex)}
                    <li class:winner={winnerSlots.has(row.slotIndex)} style="--c: {row.color}">
                        <span class="rank">{index + 1}</span>
                        <span class="dot" aria-hidden="true"></span>
                        <span class="name">{row.name}</span>
                        <span class="wins">{row.roundWins} win{row.roundWins === 1 ? '' : 's'}</span>
                    </li>
                {/each}
            </ol>

            <p class="dismiss-hint">Tap anywhere to dismiss</p>
        </div>
    </div>
{/if}

<style>
    .hud {
        position: absolute;
        inset: 0.5rem 0.5rem auto;
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        pointer-events: none;
        z-index: 5;
        font-size: 0.85rem;
        color: #e2e8f0;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
    }
    .hud-right {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        justify-content: flex-end;
    }
    .pill {
        background: color-mix(in srgb, var(--c) 25%, rgba(15, 23, 42, 0.85));
        border: 1px solid color-mix(in srgb, var(--c) 60%, transparent);
        border-radius: 999px;
        padding: 0.15rem 0.55rem;
    }
    .pill.local {
        border-color: color-mix(in srgb, var(--c) 90%, #f8fafc);
        box-shadow:
            0 0 0 1px color-mix(in srgb, var(--c) 45%, transparent),
            0 0 10px color-mix(in srgb, var(--c) 35%, transparent);
        font-weight: 600;
    }
    .you-label {
        display: inline-block;
        margin-right: 0.25rem;
        padding: 0.05rem 0.3rem;
        border-radius: 0.25rem;
        font-size: 0.65em;
        font-weight: 700;
        letter-spacing: 0.04em;
        color: #0f172a;
        background: color-mix(in srgb, var(--c) 85%, #f8fafc);
        vertical-align: 0.05em;
    }
    @media (max-width: 1024px) {
        .hud {
            inset: 0.5rem 0.5rem auto;
            /* Clear the fixed CollapsibleSidePanel hamburger (top/left 1rem, ~2.75rem) */
            padding-left: 3.25rem;
            font-size: 0.75rem;
            gap: 0.5rem;
        }
        .pill {
            padding: 0.1rem 0.4rem;
            font-size: 0.7rem;
        }
    }
    .muted {
        opacity: 0.75;
    }
    .wrap-badge {
        margin-left: 0.4rem;
        padding: 0.1rem 0.45rem;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 600;
        letter-spacing: 0.02em;
        color: #bbf7d0;
        background: rgba(74, 222, 128, 0.18);
        border: 1px solid rgba(74, 222, 128, 0.45);
    }
    .hud-left {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.15rem;
    }
    .overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.6);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 50;
        cursor: pointer;
    }
    .result-card {
        background: #1e293b;
        border: 2px solid var(--game-accent-primary, #4ade80);
        border-radius: 12px;
        padding: 1.75rem 2.25rem;
        text-align: center;
        min-width: min(22rem, 90vw);
        max-width: 28rem;
    }
    .result-card h2 {
        color: var(--game-accent-primary, #4ade80);
        font-size: 1.5rem;
        margin: 0 0 1rem;
    }
    .result-leaderboard {
        list-style: none;
        margin: 0 0 1rem;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
        text-align: left;
    }
    .result-leaderboard li {
        display: grid;
        grid-template-columns: 1.5rem auto 1fr auto;
        align-items: center;
        gap: 0.5rem;
        padding: 0.45rem 0.65rem;
        border-radius: 0.5rem;
        background: rgba(15, 23, 42, 0.65);
        border: 1px solid rgba(148, 163, 184, 0.2);
        color: #e2e8f0;
        font-size: 0.95rem;
    }
    .result-leaderboard li.winner {
        border-color: color-mix(in srgb, var(--c) 70%, transparent);
        background: color-mix(in srgb, var(--c) 18%, rgba(15, 23, 42, 0.85));
    }
    .rank {
        font-variant-numeric: tabular-nums;
        color: #94a3b8;
        font-size: 0.85rem;
    }
    .dot {
        width: 0.65rem;
        height: 0.65rem;
        border-radius: 50%;
        background: var(--c);
    }
    .name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .wins {
        font-variant-numeric: tabular-nums;
        font-weight: 600;
        color: var(--game-accent-primary, #4ade80);
        white-space: nowrap;
    }
    .dismiss-hint {
        color: #6b7280;
        font-size: 0.8rem;
        margin: 0;
    }
</style>
