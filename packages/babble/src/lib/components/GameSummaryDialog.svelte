<script lang="ts">
    import { Button, Modal, RematchActions } from 'shared-ui';
    import type { GameRecord } from '#lib/game/types.js';
    import {
        buildEndgameSummaryRows,
        describeEndReason,
        formatScoreDelta,
        formatWinnerHeadline
    } from '#lib/game/endgameSummary.js';

    interface Props {
        open: boolean;
        game: GameRecord;
        onclose: () => void;
        rematchBusy?: boolean;
        rematchError?: string | null;
        onRematch?: () => void;
        onJoinRematch?: () => void;
    }

    let {
        open,
        game,
        onclose,
        rematchBusy = false,
        rematchError = null,
        onRematch,
        onJoinRematch
    }: Props = $props();

    const hasRematch = $derived(!!game.rematchGameId);

    const rows = $derived(buildEndgameSummaryRows(game));
    const winners = $derived(
        (game.babble.winners ?? [])
            .map(slot => game.players.find(p => p.slotIndex === slot))
            .filter((p): p is NonNullable<typeof p> => !!p?.name.trim())
    );
    const headline = $derived(formatWinnerHeadline(winners));
    const summary = $derived(game.babble.endSummary);
    const reasonText = $derived(summary ? describeEndReason(game, summary) : null);
    const showAccounting = $derived(summary != null);
</script>

<Modal
    isOpen={open}
    title="Game over"
    width="min(36rem, calc(100vw - 2rem))"
    customClass="babble-game-summary-modal"
    onclose={onclose}
>
    <div class="summary" data-testid="babble-game-summary-dialog">
        <p class="headline" data-testid="babble-game-summary-winner">{headline}</p>

        {#if reasonText}
            <p class="reason" data-testid="babble-game-summary-reason">{reasonText}</p>
        {/if}

        <div class="table-wrap">
            <table class="stats-table" data-testid="babble-game-summary-table">
                <thead>
                    <tr>
                        <th scope="col">Name</th>
                        {#if showAccounting}
                            <th scope="col">Unplayed</th>
                            <th scope="col" class="num">Before</th>
                            <th scope="col" class="num">Adj</th>
                        {/if}
                        <th scope="col" class="num">Final</th>
                    </tr>
                </thead>
                <tbody>
                    {#each rows as row (row.slotIndex)}
                        <tr
                            class:winner={row.isWinner}
                            data-testid="babble-game-summary-row-{row.slotIndex}"
                        >
                            <td>
                                <div class="player-cell">
                                    <span
                                        class="swatch"
                                        style:background={row.color}
                                        aria-hidden="true"
                                    ></span>
                                    <span class="name">{row.name}</span>
                                    {#if row.isWinner}
                                        <span class="winner-tag">Winner</span>
                                    {/if}
                                </div>
                            </td>
                            {#if showAccounting}
                                <td data-testid="babble-game-summary-rack-{row.slotIndex}">
                                    <span class="rack">{row.rackDisplay}</span>
                                    {#if row.rackPoints > 0}
                                        <span class="rack-pts">({row.rackPoints})</span>
                                    {/if}
                                </td>
                                <td class="num">{row.scoreBefore}</td>
                                <td
                                    class="num adj"
                                    class:gain={row.scoreDelta > 0}
                                    class:loss={row.scoreDelta < 0}
                                    data-testid="babble-game-summary-adj-{row.slotIndex}"
                                >
                                    {formatScoreDelta(row.scoreDelta)}
                                </td>
                            {/if}
                            <td
                                class="num score"
                                data-testid="babble-game-summary-score-{row.slotIndex}"
                            >
                                {row.scoreAfter}
                            </td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>

        <div class="actions">
            {#if onRematch}
                <RematchActions
                    {hasRematch}
                    {rematchBusy}
                    {rematchError}
                    {onRematch}
                    onJoinRematch={hasRematch ? onJoinRematch : undefined}
                />
            {/if}
            <Button
                variant="secondary"
                size="md"
                onclick={onclose}
                data-testid="babble-game-summary-close"
            >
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

    .reason {
        margin: 0;
        text-align: center;
        font-size: 0.875rem;
        line-height: 1.45;
        color: #94a3b8;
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
        background: color-mix(in srgb, var(--game-accent-500, #22d3ee) 12%, transparent);
    }

    .stats-table .num {
        text-align: right;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .stats-table .score {
        font-weight: 700;
    }

    .adj.gain {
        color: var(--game-accent-secondary, #a3e635);
    }

    .adj.loss {
        color: #fb7185;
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
        color: var(--game-accent-300, #67e8f9);
        background: color-mix(in srgb, var(--game-accent-500, #22d3ee) 18%, transparent);
        border: 1px solid color-mix(in srgb, var(--game-accent-500, #22d3ee) 40%, transparent);
        border-radius: 0.35rem;
        padding: 0.1rem 0.35rem;
    }

    .rack {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        letter-spacing: 0.06em;
    }

    .rack-pts {
        margin-left: 0.35rem;
        color: #94a3b8;
        font-size: 0.8rem;
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.6rem;
        justify-content: center;
    }
</style>
