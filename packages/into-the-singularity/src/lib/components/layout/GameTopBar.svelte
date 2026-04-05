<script lang="ts">
    import { CurrencyAmount, MetricTooltip } from 'shared-ui';
    import type { GameState, Company, MacroState } from '$lib/game/types';
    import { INDUSTRIES, AI_STANCE_LABELS, normalizeAiStance } from '$lib/game/constants';
    import { formatBitcoinAmountOrThrow } from '$lib/game/utils/currencyDisplay';

    function formatOrdinal(n: number): string {
        const v = n % 100;
        if (v >= 11 && v <= 13) return `${n}th`;
        switch (n % 10) {
            case 1:
                return `${n}st`;
            case 2:
                return `${n}nd`;
            case 3:
                return `${n}rd`;
            default:
                return `${n}th`;
        }
    }

    interface Props {
        gameStateData: GameState;
        company: Company | null;
        macro: MacroState | null;
        formatGameDate: (date: Date | string) => string;
        requestedTimeRate: number;
        actualTimeRate: number;
        timeRatePeersTooltipText: string;
        onTimeRateChange: (event: Event) => void;
        formatCurrency: (amount: number) => string;
        toggleCurrencyMode: () => void;
        currencyMode: 'fiat' | 'bitcoin';
        /** First unresolved policy row (vote required or read-only while waiting on others). */
        pendingPolicyQuestion: { question: { id: string }; voteDeadlineAt?: number } | null;
        /** True when this player still must cast a vote (not only viewing status). */
        policyNeedsYourVote?: boolean;
        policyCountdownLabel: string | null;
        showPolicyModal: boolean;
        onOpenPolicyModal: () => void | Promise<void>;
        playClick?: () => void;
        /** Spectator / completed replay: do not allow changing global time rate. */
        timeRateReadOnly?: boolean;
    }

    let {
        gameStateData,
        company,
        macro,
        formatGameDate,
        requestedTimeRate,
        actualTimeRate,
        timeRatePeersTooltipText,
        onTimeRateChange,
        formatCurrency,
        toggleCurrencyMode,
        currencyMode,
        pendingPolicyQuestion,
        policyNeedsYourVote = true,
        policyCountdownLabel,
        showPolicyModal,
        onOpenPolicyModal,
        playClick,
        timeRateReadOnly = false
    }: Props = $props();

    let standingBoardOpen = $state(false);

    const policyTopBarLabel = $derived(
        policyNeedsYourVote ? 'Policy vote required' : 'View policy'
    );

    const rankLabel = $derived.by(() => {
        if (!company || company.status === 'bankrupt') return null;
        const companies = gameStateData.companies;
        const list =
            companies instanceof Map
                ? Array.from(companies.values())
                : Object.values(companies as Record<string, Company>);
        const byNetWorth = list
            .filter((c): c is Company => c != null && c.status !== 'bankrupt')
            .sort((a, b) => (b.netWorth ?? 0) - (a.netWorth ?? 0));
        const rank = byNetWorth.findIndex((c) => c.id === company.id) + 1;
        if (rank <= 0) return null;
        if (rank === 1) return 'Leading';
        return `#${rank} by net worth`;
    });

    const standingBoardRows = $derived.by(() => {
        const companies = gameStateData.companies;
        const list =
            companies instanceof Map
                ? Array.from(companies.values())
                : Object.values(companies as Record<string, Company>);
        const sorted = list
            .filter((c): c is Company => c != null)
            .sort((a, b) => (b.netWorth ?? 0) - (a.netWorth ?? 0));
        return sorted.map((c, i) => {
            const stanceKey = normalizeAiStance(c.aiStance);
            const stanceLabel = c.isAI ? AI_STANCE_LABELS[stanceKey] : '—';
            const nw =
                macro?.monetaryStandard === 'bitcoin'
                    ? formatBitcoinAmountOrThrow(c.netWorth ?? 0, macro, 'Net worth')
                    : formatCurrency(c.netWorth ?? 0);
            return {
                rankOrdinal: formatOrdinal(i + 1),
                companyId: c.id,
                name: c.name ?? '—',
                industry: INDUSTRIES[c.industry]?.name ?? c.industry,
                stance: stanceLabel,
                netWorth: nw,
                isYou: company != null && c.id === company.id,
                isBankrupt: c.status === 'bankrupt'
            };
        });
    });
</script>

<div class="border-b border-gray-700 bg-gray-800 px-4 py-2.5">
    <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div class="flex flex-wrap items-start gap-x-6 gap-y-2">
            <div class="inline-grid grid-cols-[auto_auto] gap-x-6">
                <div class="text-sm text-gray-400">Date</div>
                <div class="text-sm text-gray-400">Time Rate</div>
                <div class="text-lg font-semibold self-center">
                    {formatGameDate(gameStateData.currentDate)}
                </div>
                <div class="flex h-full min-h-0 items-center gap-2">
                    <input
                        type="range"
                        min="0"
                        max="10"
                        step="0.1"
                        value={requestedTimeRate}
                        oninput={onTimeRateChange}
                        disabled={timeRateReadOnly}
                        class="w-32 accent-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
                    />
                    <MetricTooltip text={timeRatePeersTooltipText} placement="bottom">
                        <div class="flex flex-col gap-0 leading-tight">
                            <span class="text-sm">Requested: {requestedTimeRate.toFixed(1)} days/sec</span>
                            <span class="text-xs text-gray-500">Actual: {actualTimeRate.toFixed(1)} days/sec</span>
                        </div>
                    </MetricTooltip>
                </div>
            </div>
        </div>
        <div class="flex flex-wrap items-center gap-4">
            <div>
                <div class="text-sm text-gray-400">Cash</div>
                <div class="text-lg font-semibold">
                    <CurrencyAmount
                        value={macro?.monetaryStandard === 'bitcoin' ? formatBitcoinAmountOrThrow(company?.cash ?? 0, macro, 'Cash') : formatCurrency(company?.cash || 0)}
                        scaleAmount={company?.cash ?? 0}
                        scaleTooltipMode={macro?.monetaryStandard === 'bitcoin' ? 'compact' : 'usdFiat'}
                    />
                </div>
            </div>
            <div>
                <div class="text-sm text-gray-400">Net Worth</div>
                <div class="text-lg font-semibold">
                    <CurrencyAmount
                        value={macro?.monetaryStandard === 'bitcoin' ? formatBitcoinAmountOrThrow(company?.netWorth ?? 0, macro, 'Net worth') : formatCurrency(company?.netWorth || 0)}
                        scaleAmount={company?.netWorth ?? 0}
                        scaleTooltipMode={macro?.monetaryStandard === 'bitcoin' ? 'compact' : 'usdFiat'}
                    />
                </div>
            </div>
            {#if rankLabel}
                <div
                    class="standing-board-wrap relative inline-block"
                    onmouseenter={() => (standingBoardOpen = true)}
                    onmouseleave={() => (standingBoardOpen = false)}
                    role="group"
                    aria-label="Net worth standings; hover for full leaderboard"
                >
                    <div class="text-sm text-gray-400">Standing</div>
                    <div
                        class="text-base font-medium {rankLabel === 'Leading'
                            ? 'text-emerald-400'
                            : 'text-gray-300'}"
                    >
                        {rankLabel}
                    </div>
                    {#if standingBoardOpen && standingBoardRows.length > 0}
                        <div class="standing-board-panel" role="tooltip">
                            <div class="standing-board-title">Net worth standings</div>
                            <div class="standing-board-scroll">
                                <table class="standing-board-table">
                                    <thead>
                                        <tr>
                                            <th>Rank</th>
                                            <th>Name</th>
                                            <th>Industry</th>
                                            <th>Stance</th>
                                            <th>Net worth</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {#each standingBoardRows as row (row.companyId)}
                                            <tr
                                                class:text-emerald-400={row.isYou}
                                                class:font-bold={row.isYou}
                                                class:opacity-60={row.isBankrupt}
                                            >
                                                <td>{row.rankOrdinal}</td>
                                                <td>{row.name}</td>
                                                <td>{row.industry}</td>
                                                <td>{row.stance}</td>
                                                <td class="whitespace-nowrap">{row.netWorth}</td>
                                            </tr>
                                        {/each}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    {/if}
                </div>
            {/if}
            {#if macro?.monetaryStandard !== 'bitcoin'}
                <div>
                    <button
                        onclick={() => {
                            playClick?.();
                            toggleCurrencyMode();
                        }}
                        class="rounded bg-gray-700 px-3 py-1 text-sm font-medium transition-colors hover:bg-gray-600"
                        title="Toggle currency display"
                    >
                        {currencyMode === 'fiat' ? '$ USD' : '₿ BTC'}
                    </button>
                </div>
            {/if}
            {#if macro?.monetaryStandard === 'bitcoin'}
                <div class="px-3 py-1 text-sm text-gray-400" title="Bitcoin standard: all values in BTC">
                    ₿
                </div>
            {/if}
            {#if pendingPolicyQuestion && !showPolicyModal}
                <button
                    onclick={() => {
                        playClick?.();
                        onOpenPolicyModal();
                    }}
                    class="rounded bg-cyan-600 px-4 py-2 font-medium text-white hover:bg-cyan-500"
                >
                    {policyTopBarLabel}
                    {#if policyCountdownLabel}
                        ({policyCountdownLabel})
                    {/if}
                </button>
            {/if}
        </div>
    </div>
</div>

<style>
    .standing-board-wrap {
        cursor: help;
    }

    .standing-board-panel {
        position: absolute;
        top: calc(100% - 4px);
        right: 0;
        z-index: 99999;
        padding-top: 10px;
        min-width: min(35rem, 96vw);
        max-width: min(45rem, 97vw);
        padding: 0.65rem 0.75rem 0.75rem;
        border-radius: 6px;
        border: 1px solid rgba(96, 165, 250, 0.35);
        background: rgba(17, 24, 39, 0.98);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55);
        pointer-events: auto;
    }

    .standing-board-title {
        font-size: 0.7rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #94a3b8;
        margin-bottom: 0.4rem;
    }

    .standing-board-scroll {
        max-height: 16rem;
        overflow: auto;
        overflow-x: auto;
        border: 1px solid rgba(148, 163, 184, 0.22);
        border-radius: 6px;
    }

    .standing-board-table {
        width: 100%;
        font-size: 0.8rem;
        border-collapse: collapse;
    }

    .standing-board-table th,
    .standing-board-table td {
        padding: 0.35rem 0.5rem;
        text-align: left;
        vertical-align: top;
    }

    .standing-board-table th {
        color: #94a3b8;
        font-weight: 600;
        position: sticky;
        top: 0;
        background: rgba(17, 24, 39, 0.98);
        z-index: 1;
    }

    .standing-board-table td {
        color: #e2e8f0;
    }
</style>
