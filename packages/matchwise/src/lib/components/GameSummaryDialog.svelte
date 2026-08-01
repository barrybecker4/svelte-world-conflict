<script lang="ts">
    import { Button, Modal } from 'shared-ui';
    import type { GameRecord } from '$lib/game/types';
    import { buildGameSummaryRows, formatWinnerHeadline } from '$lib/game/gameSummary';

    interface Props {
        open: boolean;
        game: GameRecord;
        rematchBusy?: boolean;
        rematchError?: string | null;
        onclose: () => void;
        onRematch?: () => void;
        onJoinRematch?: () => void;
        onHome?: () => void;
    }

    let {
        open,
        game,
        rematchBusy = false,
        rematchError = null,
        onclose,
        onRematch,
        onJoinRematch,
        onHome
    }: Props = $props();

    const rows = $derived(buildGameSummaryRows(game));
    const winners = $derived(
        (game.matchwise.winnerSlots ?? [])
            .map(slot => game.players.find(p => p.slotIndex === slot))
            .filter((p): p is NonNullable<typeof p> => !!p?.name.trim())
    );
    const headline = $derived(formatWinnerHeadline(winners));
    const hasRematch = $derived(!!game.rematchGameId);
</script>

<Modal
    isOpen={open}
    title="Game over"
    width="min(32rem, calc(100vw - 2rem))"
    customClass="game-summary-modal"
    onclose={onclose}
>
    <div class="summary" data-testid="game-summary-dialog">
        <p class="headline" data-testid="game-summary-winner">{headline}</p>

        <div class="table-wrap">
            <table class="stats-table" data-testid="game-summary-table">
                <thead>
                    <tr>
                        <th scope="col">Name</th>
                        <th scope="col" class="num">Valid</th>
                        <th scope="col" class="num">Invalid</th>
                        <th scope="col" class="num">Score</th>
                    </tr>
                </thead>
                <tbody>
                    {#each rows as row (row.slotIndex)}
                        <tr class:winner={row.isWinner} data-testid="game-summary-row-{row.slotIndex}">
                            <td>
                                <div class="player-cell">
                                    <span class="swatch" style:background={row.color} aria-hidden="true"></span>
                                    <span class="name">{row.name}</span>
                                    {#if row.isWinner}
                                        <span class="winner-tag">Winner</span>
                                    {/if}
                                </div>
                            </td>
                            <td class="num" data-testid="game-summary-valid-{row.slotIndex}">{row.validClaims}</td>
                            <td class="num" data-testid="game-summary-invalid-{row.slotIndex}">
                                {row.invalidClaims}
                            </td>
                            <td class="num score" data-testid="game-summary-score-{row.slotIndex}">{row.score}</td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>

        {#if rematchError}
            <p class="rematch-error" role="alert">{rematchError}</p>
        {/if}

        <div class="actions">
            {#if hasRematch && onJoinRematch}
                <Button
                    variant="primary"
                    size="md"
                    onclick={onJoinRematch}
                    disabled={rematchBusy}
                    data-testid="game-summary-join-rematch"
                >
                    {rematchBusy ? 'Joining…' : 'Join rematch'}
                </Button>
            {:else if onRematch}
                <Button
                    variant="primary"
                    size="md"
                    onclick={onRematch}
                    disabled={rematchBusy}
                    data-testid="game-summary-rematch"
                >
                    {rematchBusy ? 'Starting…' : 'Rematch'}
                </Button>
            {/if}
            {#if onHome}
                <Button variant="secondary" size="md" onclick={onHome} data-testid="game-summary-home">
                    Home
                </Button>
            {/if}
            <Button variant="ghost" size="md" onclick={onclose} data-testid="game-summary-close">
                Close
            </Button>
        </div>
    </div>
</Modal>

<style>
    .summary {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        padding: 0.25rem 0.15rem 0.15rem;
    }

    .headline {
        margin: 0;
        text-align: center;
        font-size: 1.15rem;
        font-weight: 700;
        color: var(--text-primary, #f3f4f6);
    }

    .table-wrap {
        overflow-x: auto;
        border: 1px solid #374151;
        border-radius: 0.55rem;
        background: #0b1220;
    }

    .stats-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.9rem;
    }

    .stats-table th,
    .stats-table td {
        padding: 0.65rem 0.75rem;
        text-align: left;
        border-bottom: 1px solid #1f2937;
    }

    .stats-table th {
        font-size: 0.75rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #9ca3af;
        background: #111827;
    }

    .stats-table tbody tr:last-child td {
        border-bottom: none;
    }

    .stats-table tr.winner td {
        background: color-mix(in srgb, var(--game-accent-500, #38bdf8) 12%, transparent);
    }

    .stats-table .num {
        text-align: right;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .stats-table .score {
        font-weight: 700;
    }

    td {
        color: #e5e7eb;
    }

    .player-cell {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        flex-wrap: wrap;
    }

    .swatch {
        width: 0.7rem;
        height: 0.7rem;
        border-radius: 999px;
        flex-shrink: 0;
        box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.2);
    }

    .name {
        font-weight: 600;
    }

    .winner-tag {
        font-size: 0.65rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--game-accent-300, #7dd3fc);
        background: color-mix(in srgb, var(--game-accent-500, #38bdf8) 18%, transparent);
        border: 1px solid color-mix(in srgb, var(--game-accent-500, #38bdf8) 40%, transparent);
        border-radius: 0.35rem;
        padding: 0.1rem 0.35rem;
    }

    .rematch-error {
        margin: 0;
        text-align: center;
        color: #f87171;
        font-size: 0.875rem;
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.6rem;
        justify-content: center;
    }
</style>
