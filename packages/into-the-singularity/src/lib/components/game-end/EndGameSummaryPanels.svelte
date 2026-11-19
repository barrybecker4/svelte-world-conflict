<script lang="ts">
    import { CurrencyAmount } from 'shared-ui';
    import type { CurrencyScaleTooltipMode } from 'shared-ui/utils/currencyScaleTooltip';
    import type { StandingRow, MyEndStats } from '#lib/composables/game-end/endGameSummary.js';

    interface Props {
        variant: 'victory' | 'defeat';
        /** `compact`: #, Company, Net Worth (narrow modals). `full`: adds Industry, Stance, Difficulty (recap). */
        standingsColumns?: 'compact' | 'full';
        standings: StandingRow[];
        myStats: MyEndStats | null;
        formatCurrency: (amount: number) => string;
        /** Matches formatCurrency suffix tiers (usdFiat for $…K/M/…, compact for ₿ M+). */
        currencyScaleTooltipMode?: CurrencyScaleTooltipMode;
    }

    let {
        variant,
        standingsColumns = 'full',
        standings,
        myStats,
        formatCurrency,
        currencyScaleTooltipMode = 'usdFiat'
    }: Props = $props();
</script>

<div class="end-game-summary {variant === 'victory' ? 'victory' : 'defeat'}">
    {#if myStats}
        <div class="stats-block text-left">
            <div class="stats-label">Your stats</div>
            <div class="stats-row">
                Net worth:
                <CurrencyAmount
                    value={formatCurrency(myStats.netWorth)}
                    scaleAmount={myStats.netWorth}
                    scaleTooltipMode={currencyScaleTooltipMode}
                />
            </div>
            <div class="stats-row">Patents: {myStats.patentsCount}</div>
            {#if myStats.milestonesReached.length > 0}
                <div class="stats-row">Milestones: {myStats.milestonesReached.length}</div>
            {/if}
        </div>
    {/if}

    {#if standings.length > 0}
        <div class="standings-block text-left">
            <div class="standings-label">Final standings</div>
            <div class="standings-scroll" class:standings-scroll-wide={standingsColumns === 'full'}>
                <table class="standings-table" role="grid">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Company</th>
                            {#if standingsColumns === 'full'}
                                <th>Industry</th>
                                <th>Stance</th>
                                <th>Difficulty</th>
                            {/if}
                            <th>Net Worth</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each standings as row (row.rank)}
                            <tr
                                class:you-win={variant === 'victory' && row.isYou}
                                class:you-lose={variant === 'defeat' && row.isYou}
                            >
                                <td>{row.rank}</td>
                                <td>{row.companyName}{row.isYou ? ' (You)' : ''}</td>
                                {#if standingsColumns === 'full'}
                                    <td>{row.industry}</td>
                                    <td>{row.stance}</td>
                                    <td>{row.difficulty}</td>
                                {/if}
                                <td class="whitespace-nowrap">
                                    <CurrencyAmount
                                        value={formatCurrency(row.netWorth)}
                                        scaleAmount={row.netWorth}
                                        scaleTooltipMode={currencyScaleTooltipMode}
                                    />
                                </td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        </div>
    {/if}
</div>

<style>
    .end-game-summary > :not(:first-child) {
        margin-top: 1rem;
        padding-top: 1rem;
        border-top: 1px solid rgba(148, 163, 184, 0.2);
    }

    .end-game-summary.victory > :not(:first-child) {
        border-top-color: rgba(34, 197, 94, 0.25);
    }

    .stats-label,
    .standings-label {
        font-size: 0.8rem;
        font-weight: 600;
        margin-bottom: 0.35rem;
    }

    .victory .stats-label,
    .victory .standings-label {
        color: rgba(34, 197, 94, 0.9);
    }

    .defeat .stats-label,
    .defeat .standings-label {
        color: #94a3b8;
    }

    .stats-row {
        font-size: 0.85rem;
        color: #e2e8f0;
        margin: 0.2rem 0;
    }

    .standings-scroll {
        max-height: 14rem;
        overflow-y: auto;
        overflow-x: hidden;
        border: 1px solid rgba(148, 163, 184, 0.25);
        border-radius: 6px;
    }

    .standings-scroll-wide {
        overflow-x: auto;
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

    .standings-table tr.you-win td {
        color: #22c55e;
        font-weight: 500;
    }

    .standings-table tr.you-lose td {
        color: #a78bfa;
        font-weight: 500;
    }
</style>
