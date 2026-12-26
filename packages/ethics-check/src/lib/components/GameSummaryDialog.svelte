<script lang="ts">
    import { Button, Modal, RematchActions } from 'shared-ui';
    import {
        buildGameSummaryRows,
        formatGameOverHeadline,
        formatGameOverReason,
        gameOverOutcome
    } from '#lib/game/gameSummary.js';
    import type { GameRecord } from '#lib/game/types.js';

    interface Props {
        open: boolean;
        game: GameRecord;
        mySlot: number | null;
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
        mySlot,
        rematchBusy = false,
        rematchError = null,
        onclose,
        onRematch,
        onJoinRematch,
        onHome
    }: Props = $props();

    const rows = $derived(buildGameSummaryRows(game));
    const outcome = $derived(gameOverOutcome(game, mySlot));
    const headline = $derived(formatGameOverHeadline(game, mySlot));
    const reason = $derived(formatGameOverReason(game, mySlot));
    const hasRematch = $derived(!!game.rematchGameId);
    const turnsPlayed = $derived(game.ethicsState.turnLog.length);
    const challenges = $derived(game.ethicsState.turnLog.filter(entry => entry.challenge).length);
</script>

<Modal
    isOpen={open}
    title="Game over"
    width="min(32rem, calc(100vw - 2rem))"
    customClass="game-summary-modal"
    {onclose}
>
    <div class="summary" data-testid="game-summary-dialog" data-outcome={outcome}>
        <p
            class="headline"
            class:victory={outcome === 'victory'}
            class:defeat={outcome === 'defeat'}
            data-testid="game-summary-winner"
        >
            {headline}
        </p>
        <p class="reason" data-testid="game-summary-reason">{reason}</p>

        <div class="table-wrap">
            <table class="stats-table" data-testid="game-summary-table">
                <thead>
                    <tr>
                        <th scope="col">Name</th>
                        <th scope="col" class="num">Cards</th>
                        <th scope="col" class="num">Matches</th>
                    </tr>
                </thead>
                <tbody>
                    {#each rows as row (row.slotIndex)}
                        <tr class:winner={row.isWinner} data-testid="game-summary-row-{row.slotIndex}">
                            <td>
                                <div class="player-cell">
                                    <span class="swatch" style:background={row.color} aria-hidden="true"></span>
                                    <span class="name">{row.name}</span>
                                    {#if row.slotIndex === mySlot}
                                        <span class="you-tag">You</span>
                                    {/if}
                                    {#if row.isWinner}
                                        <span class="winner-tag">Winner</span>
                                    {/if}
                                </div>
                            </td>
                            <td class="num" data-testid="game-summary-cards-{row.slotIndex}">{row.cardsLeft}</td>
                            <td class="num" data-testid="game-summary-matches-{row.slotIndex}">{row.matches}</td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>

        <p class="meta" data-testid="game-summary-meta">
            {turnsPlayed} turn{turnsPlayed === 1 ? '' : 's'} · {challenges} challenge{challenges === 1 ? '' : 's'}
        </p>

        <div class="actions">
            <RematchActions
                {hasRematch}
                {rematchBusy}
                {rematchError}
                {onRematch}
                onJoinRematch={hasRematch ? onJoinRematch : undefined}
            />
            {#if onHome}
                <Button variant="secondary" size="md" onclick={onHome} data-testid="game-summary-home">Home</Button>
            {/if}
            <Button variant="ghost" size="md" onclick={onclose} data-testid="game-summary-close">Close</Button>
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
        font-size: 1.7rem;
        font-weight: 800;
        letter-spacing: -0.02em;
        color: var(--text-primary, #f3f4f6);
    }

    .headline.victory {
        color: #4ade80;
    }

    .headline.defeat {
        color: #f87171;
    }

    .reason {
        margin: 0;
        text-align: center;
        font-size: 0.95rem;
        line-height: 1.45;
        color: #d4d4d8;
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
        background: color-mix(in srgb, #34d399 14%, transparent);
    }

    .stats-table .num {
        text-align: right;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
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

    .you-tag,
    .winner-tag {
        font-size: 0.65rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        border-radius: 0.35rem;
        padding: 0.1rem 0.35rem;
    }

    .you-tag {
        color: #fde68a;
        background: color-mix(in srgb, var(--game-accent, #f59e0b) 18%, transparent);
        border: 1px solid color-mix(in srgb, var(--game-accent, #f59e0b) 40%, transparent);
    }

    .winner-tag {
        color: #bbf7d0;
        background: rgb(52 211 153 / 0.16);
        border: 1px solid rgb(52 211 153 / 0.4);
    }

    .meta {
        margin: 0;
        text-align: center;
        font-size: 0.8rem;
        color: #a1a1aa;
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.6rem;
        justify-content: center;
        align-items: center;
    }
</style>
