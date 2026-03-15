<script lang="ts">
    import { Modal } from 'shared-ui';
    import { getGameEndReasonText, formatGameEndDate } from '$lib/composables/useGameEndState';
    import type { StandingRow, MyEndStats } from '$lib/composables/game-end/endGameSummary';

    interface Props {
        isOpen: boolean;
        onClose: () => void;
        winnerName: string | null;
        isTie: boolean;
        /** Raw end reason from server (last_standing | end_year | tie | singularity). */
        endReason?: string;
        /** Game date when the game ended (e.g. from last state currentDate). */
        endDate?: Date | string | null;
        /** When set, winner name could not be resolved; shown so the bug can be fixed at the source. */
        diagnosticMessage?: string | null;
        /** Final standings by net worth (optional). */
        standings?: StandingRow[];
        /** Current player's end-game stats (optional). */
        myStats?: MyEndStats | null;
        /** Format net worth for display. */
        formatCurrency?: (amount: number) => string;
        /** Called when user clicks "Back to lobby". */
        onBackToLobby?: () => void;
        /** Called when user clicks "Try another scenario". */
        onTryAnotherScenario?: () => void;
    }

    let {
        isOpen,
        onClose,
        winnerName,
        isTie,
        endReason,
        endDate = null,
        diagnosticMessage = null,
        standings = [],
        myStats = null,
        formatCurrency = (n: number) => String(n),
        onBackToLobby,
        onTryAnotherScenario
    }: Props = $props();

    const reasonText = $derived(getGameEndReasonText(endReason));
    const dateText = $derived(formatGameEndDate(endDate ?? undefined));

    const message = $derived(
        endReason === 'humanity_wipeout'
            ? 'Everyone loses – humanity was wiped out.'
            : endReason === 'all_humans_out'
              ? 'All human players went bankrupt or left. Game over.'
              : isTie
                ? 'All players went bankrupt.'
                : winnerName
                  ? `Game over – ${winnerName} won.`
                  : 'Game over – A winner was declared.'
    );
</script>

<Modal
    isOpen={isOpen}
    title="Game Over"
    showHeader={true}
    showCloseButton={true}
    width="420px"
    onclose={onClose}
>
    <div class="game-over-content" data-testid="game-over-result">
        <p class="result-text">{message}</p>
        {#if dateText}
            <p class="end-date">Game ended on {dateText}.</p>
        {/if}
        <p class="reason" data-testid="game-over-end-reason">Why: {reasonText}</p>
        {#if diagnosticMessage}
            <p class="diagnostic" data-testid="game-over-diagnostic">Diagnostic (fix at source): {diagnosticMessage}</p>
        {/if}

        {#if myStats}
            <div class="stats-block">
                <div class="stats-label">Your stats</div>
                <div class="stats-row">Net worth: {formatCurrency(myStats.netWorth)}</div>
                <div class="stats-row">Patents: {myStats.patentsCount}</div>
                {#if myStats.milestonesReached.length > 0}
                    <div class="stats-row">Milestones: {myStats.milestonesReached.length}</div>
                {/if}
            </div>
        {/if}

        {#if standings.length > 0}
            <div class="standings-block">
                <div class="standings-label">Final standings</div>
                <div class="standings-scroll">
                    <table class="standings-table" role="grid">
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>Company</th>
                                <th>Net worth</th>
                            </tr>
                        </thead>
                        <tbody>
                            {#each standings as row (row.rank)}
                                <tr class:you={row.isYou}>
                                    <td>{row.rank}</td>
                                    <td>{row.companyName}{row.isYou ? ' (You)' : ''}</td>
                                    <td>{formatCurrency(row.netWorth)}</td>
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                </div>
            </div>
        {/if}

        <div class="cta-row">
            {#if onBackToLobby}
                <button type="button" class="cta-btn primary" onclick={onBackToLobby}>Back to lobby</button>
            {/if}
            {#if onTryAnotherScenario}
                <button type="button" class="cta-btn secondary" onclick={onTryAnotherScenario}>Try another scenario</button>
            {/if}
        </div>
    </div>
</Modal>

<style>
    .game-over-content {
        text-align: center;
        padding: 1.25rem 1.5rem 1.5rem;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.4);
        background: rgba(51, 65, 85, 0.3);
    }

    .result-text {
        font-size: 1rem;
        font-weight: normal;
        margin: 0;
        line-height: 1.5;
        color: #e2e8f0;
    }

    .end-date {
        font-size: 0.9rem;
        margin: 0.5rem 0 0;
        color: #94a3b8;
    }

    .reason {
        font-size: 0.85rem;
        margin: 0.75rem 0 0;
        color: #94a3b8;
        line-height: 1.4;
    }

    .diagnostic {
        font-size: 0.75rem;
        margin: 0.75rem 0 0;
        padding: 0.5rem;
        border-radius: 4px;
        background: rgba(251, 191, 36, 0.15);
        color: #fcd34d;
        word-break: break-all;
        text-align: left;
    }

    .stats-block,
    .standings-block {
        text-align: left;
        margin-top: 1rem;
        padding-top: 1rem;
        border-top: 1px solid rgba(148, 163, 184, 0.3);
    }

    .stats-label,
    .standings-label {
        font-size: 0.8rem;
        font-weight: 600;
        color: #94a3b8;
        margin-bottom: 0.35rem;
    }

    .stats-row {
        font-size: 0.85rem;
        color: #e2e8f0;
        margin: 0.2rem 0;
    }

    .standings-scroll {
        max-height: 10.5rem;
        overflow-y: auto;
        overflow-x: hidden;
        border: 1px solid rgba(148, 163, 184, 0.25);
        border-radius: 6px;
    }

    .standings-table {
        width: 100%;
        font-size: 0.85rem;
        border-collapse: collapse;
    }

    .standings-table th,
    .standings-table td {
        padding: 0.35rem 0.5rem;
        text-align: left;
    }

    .standings-table th {
        color: #94a3b8;
        font-weight: 600;
    }

    .standings-table td {
        color: #e2e8f0;
    }

    .standings-table tr.you td {
        color: #a78bfa;
        font-weight: 500;
    }

    .cta-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        justify-content: center;
        margin-top: 1rem;
    }

    .cta-btn {
        padding: 0.5rem 1rem;
        border-radius: 8px;
        font-weight: 500;
        cursor: pointer;
        border: none;
        font-size: 0.9rem;
    }

    .cta-btn.primary {
        background: rgba(148, 163, 184, 0.2);
        color: #e2e8f0;
        border: 1px solid rgba(148, 163, 184, 0.4);
    }

    .cta-btn.primary:hover {
        background: rgba(148, 163, 184, 0.3);
    }

    .cta-btn.secondary {
        background: rgba(167, 139, 250, 0.2);
        color: #c4b5fd;
        border: 1px solid rgba(167, 139, 250, 0.4);
    }

    .cta-btn.secondary:hover {
        background: rgba(167, 139, 250, 0.3);
    }
</style>
