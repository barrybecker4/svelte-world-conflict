<script lang="ts">
    import { Modal } from 'shared-ui';
    import { getGameEndReasonText, formatGameEndDate } from '$lib/composables/useGameEndState';
    import type { StandingRow, MyEndStats } from '$lib/composables/game-end/endGameSummary';

    interface Props {
        isOpen: boolean;
        onClose: () => void;
        /** Raw end reason from server (last_standing | end_year | singularity). */
        reason?: string;
        /** Game date when the game ended (e.g. from last state currentDate). */
        endDate?: Date | string | null;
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
        reason = 'last_standing',
        endDate = null,
        standings = [],
        myStats = null,
        formatCurrency = (n: number) => String(n),
        onBackToLobby,
        onTryAnotherScenario
    }: Props = $props();

    const reasonText = $derived(getGameEndReasonText(reason));
    const dateText = $derived(formatGameEndDate(endDate ?? undefined));

    const message = $derived(
        reason === 'end_year'
            ? 'Congratulations! You had the most assets at the end year.'
            : reason === 'singularity'
              ? 'Congratulations! You had the most assets when the technological singularity was reached.'
              : 'Congratulations! You are the last company standing.'
    );
</script>

<Modal
    isOpen={isOpen}
    title="Victory!"
    showHeader={true}
    showCloseButton={true}
    width="420px"
    onclose={onClose}
>
    <div class="victory-content" data-testid="game-result">
        <div class="result-icon" aria-hidden="true">🏆</div>
        <p class="result-text">{message}</p>
        {#if dateText}
            <p class="end-date">Game ended on {dateText}.</p>
        {/if}
        <p class="reason" data-testid="victory-end-reason">Why: {reasonText}</p>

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
    .victory-content {
        text-align: center;
        padding: 1.25rem 1.5rem 1.5rem;
        border-radius: 8px;
        border: 1px solid rgba(34, 197, 94, 0.4);
        background: rgba(34, 197, 94, 0.15);
    }

    .result-icon {
        font-size: 3rem;
        line-height: 1;
        margin: 0 auto 1rem;
        display: block;
    }

    .result-text {
        font-size: 1rem;
        font-weight: normal;
        margin: 0;
        line-height: 1.5;
        color: #22c55e;
    }

    .end-date {
        font-size: 0.9rem;
        margin: 0.5rem 0 0;
        color: rgba(34, 197, 94, 0.9);
    }

    .reason {
        font-size: 0.85rem;
        margin: 0.75rem 0 0;
        color: rgba(34, 197, 94, 0.85);
        line-height: 1.4;
    }

    .stats-block,
    .standings-block {
        text-align: left;
        margin-top: 1rem;
        padding-top: 1rem;
        border-top: 1px solid rgba(34, 197, 94, 0.3);
    }

    .stats-label,
    .standings-label {
        font-size: 0.8rem;
        font-weight: 600;
        color: rgba(34, 197, 94, 0.9);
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
        border: 1px solid rgba(34, 197, 94, 0.25);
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
        color: #22c55e;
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
        background: rgba(34, 197, 94, 0.25);
        color: #22c55e;
        border: 1px solid rgba(34, 197, 94, 0.5);
    }

    .cta-btn.primary:hover {
        background: rgba(34, 197, 94, 0.35);
    }

    .cta-btn.secondary {
        background: rgba(148, 163, 184, 0.2);
        color: #e2e8f0;
        border: 1px solid rgba(148, 163, 184, 0.4);
    }

    .cta-btn.secondary:hover {
        background: rgba(148, 163, 184, 0.3);
    }
</style>
