<script lang="ts">
    import { CurrencyAmount, MetricTooltip } from 'shared-ui';
    import type { GameState, Company, MacroState } from '#lib/game/types.js';
    import { DEFAULT_MAX_TIME_RATE, INDUSTRIES, AI_STANCE_LABELS, normalizeAiStance } from '#lib/game/constants/index.js';
    import { formatBitcoinAmountOrThrow } from '#lib/game/utils/currencyDisplay.js';
    import { getIndustryRaceRows, getNearestRivalSummary } from '#lib/client/industryCompetition.js';
    import {
        NET_WORTH_MOMENTUM_DISPLAY_CAP,
        clampNetWorthMomentumPercent,
        formatSignedNetWorthMomentumPercent
    } from '#lib/game/utils/formatNetWorthMomentumPercent.js';
    import { bumpEngagementMetric } from '#lib/client/engagementMetrics.js';
    import { findCompanyById, getCompanyList } from '#lib/game/utils/companyUtils.js';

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
        playClick,
        timeRateReadOnly = false
    }: Props = $props();

    const timeRateSliderMax = $derived(gameStateData.config?.maxTimeRate ?? DEFAULT_MAX_TIME_RATE);

    let standingBoardOpen = $state(false);
    let standingsMode = $state<'industry' | 'global'>('industry');

    const rankLabel = $derived.by(() => {
        if (!company || company.status === 'bankrupt') return null;
        const byNetWorth = getCompanyList(gameStateData.companies)
            .filter((c): c is Company => c != null && c.status === 'active')
            .sort((a, b) => (b.netWorth ?? 0) - (a.netWorth ?? 0));
        const rank = byNetWorth.findIndex(c => c.id === company.id) + 1;
        if (rank <= 0) return null;
        if (rank === 1) return 'Leading';
        return `#${rank} by net worth`;
    });

    const currencyScaleTooltipMode = $derived(
        macro?.monetaryStandard === 'bitcoin' ? ('compact' as const) : ('usdFiat' as const)
    );

    const standingBoardRows = $derived.by(() => {
        const industryRows = company ? getIndustryRaceRows(gameStateData, company) : [];
        if (standingsMode === 'industry' && industryRows.length > 1) {
            return industryRows.map((row, i) => {
                const source = findCompanyById(gameStateData.companies, row.companyId);
                const stanceKey = normalizeAiStance(source?.aiStance);
                const netWorthRaw = row.netWorth;
                return {
                    rankOrdinal: formatOrdinal(i + 1),
                    companyId: row.companyId,
                    name: row.name,
                    industry: source ? (INDUSTRIES[source.industry]?.name ?? source.industry) : '—',
                    stance: source?.isAI ? AI_STANCE_LABELS[stanceKey] : '—',
                    netWorthRaw,
                    netWorth:
                        macro?.monetaryStandard === 'bitcoin'
                            ? formatBitcoinAmountOrThrow(netWorthRaw, macro, 'Net worth', 'none')
                            : formatCurrency(netWorthRaw),
                    isYou: row.isYou,
                    isBankrupt: row.isBankrupt,
                    progressPct: row.progressPct,
                    momentumDisplay: source
                        ? formatSignedNetWorthMomentumPercent(source.netWorth, source.valuationAtStartOfYear)
                        : 'n/a'
                };
            });
        }
        const sorted = getCompanyList(gameStateData.companies)
            .filter((c): c is Company => c != null && c.status !== 'acquired')
            .sort((a, b) => (b.netWorth ?? 0) - (a.netWorth ?? 0));
        return sorted.map((c, i) => {
            const stanceKey = normalizeAiStance(c.aiStance);
            const stanceLabel = c.isAI ? AI_STANCE_LABELS[stanceKey] : '—';
            const netWorthRaw = c.netWorth ?? 0;
            const nw =
                macro?.monetaryStandard === 'bitcoin'
                    ? formatBitcoinAmountOrThrow(netWorthRaw, macro, 'Net worth', 'none')
                    : formatCurrency(netWorthRaw);
            return {
                rankOrdinal: formatOrdinal(i + 1),
                companyId: c.id,
                name: c.name ?? '—',
                industry: INDUSTRIES[c.industry]?.name ?? c.industry,
                stance: stanceLabel,
                netWorthRaw,
                netWorth: nw,
                isYou: company != null && c.id === company.id,
                isBankrupt: c.status === 'bankrupt',
                progressPct:
                    sorted.length > 0
                        ? Math.max(8, ((c.netWorth ?? 0) / Math.max(1, sorted[0].netWorth ?? 1)) * 100)
                        : 0,
                momentumDisplay: formatSignedNetWorthMomentumPercent(c.netWorth, c.valuationAtStartOfYear)
            };
        });
    });

    const industryRival = $derived.by(() => {
        if (!company) return null;
        return getNearestRivalSummary(gameStateData, company);
    });

    const momentumLabel = $derived.by(() => {
        if (!company) return 'Flat';
        const baseline = company.valuationAtStartOfYear || company.valuation || 0;
        if (baseline <= 0) return 'Flat';
        const rawPct = (((company.netWorth ?? 0) - baseline) / baseline) * 100;
        if (!Number.isFinite(rawPct)) return 'Flat';
        const pct = clampNetWorthMomentumPercent(rawPct);
        const capped = Math.abs(rawPct) > NET_WORTH_MOMENTUM_DISPLAY_CAP;
        const suffixExtra = capped ? '+' : '';
        if (pct > 2) return `Up ${Math.abs(pct).toFixed(1)}${suffixExtra}%`;
        if (pct < -2) return `Down ${Math.abs(pct).toFixed(1)}${suffixExtra}%`;
        return 'Flat';
    });

    const riskLabel = $derived.by(() => {
        if (!company) return 'Unknown';
        const debtRatio = company.netWorth > 0 ? (company.totalDebt ?? 0) / company.netWorth : 1;
        if (debtRatio > 0.9) return 'High risk';
        if (debtRatio > 0.5) return 'Moderate risk';
        return 'Low risk';
    });
</script>

<div class="border-b border-gray-700 bg-gray-800 px-4 py-2.5">
    <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div class="flex flex-wrap items-start gap-x-6 gap-y-2">
            <div class="inline-grid grid-cols-[auto_auto] gap-x-6">
                <div class="text-sm text-gray-400">Date</div>
                <div class="text-sm text-gray-400">Time Rate</div>
                <div class="self-center text-lg font-semibold">
                    {formatGameDate(gameStateData.currentDate)}
                </div>
                <div class="flex h-full min-h-0 items-center gap-2">
                    <input
                        type="range"
                        min="0"
                        max={timeRateSliderMax}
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
                        value={macro?.monetaryStandard === 'bitcoin'
                            ? formatBitcoinAmountOrThrow(company?.cash ?? 0, macro, 'Cash')
                            : formatCurrency(company?.cash || 0)}
                        scaleAmount={company?.cash ?? 0}
                        scaleTooltipMode={macro?.monetaryStandard === 'bitcoin' ? 'compact' : 'usdFiat'}
                    />
                </div>
            </div>
            <div>
                <div class="text-sm text-gray-400">Net Worth</div>
                <div class="text-lg font-semibold">
                    <CurrencyAmount
                        value={macro?.monetaryStandard === 'bitcoin'
                            ? formatBitcoinAmountOrThrow(company?.netWorth ?? 0, macro, 'Net worth', 'none')
                            : formatCurrency(company?.netWorth || 0)}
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
                    <div class="text-base font-medium {rankLabel === 'Leading' ? 'text-emerald-400' : 'text-gray-300'}">
                        {rankLabel}
                    </div>
                    <div class="text-[11px] text-gray-500">
                        Momentum: {momentumLabel} | {riskLabel}
                    </div>
                    {#if standingBoardOpen && standingBoardRows.length > 0}
                        <div class="standing-board-panel" role="tooltip">
                            <div class="flex items-center justify-between gap-2">
                                <div class="standing-board-title">
                                    {standingsMode === 'industry'
                                        ? 'Industry lane standings'
                                        : 'Global net worth standings'}
                                </div>
                                <button
                                    type="button"
                                    class="rounded border border-slate-500/40 px-2 py-0.5 text-[11px] text-slate-200 hover:bg-slate-700/60"
                                    onclick={() => {
                                        standingsMode = standingsMode === 'industry' ? 'global' : 'industry';
                                        bumpEngagementMetric('standings_mode_toggle');
                                    }}
                                >
                                    {standingsMode === 'industry' ? 'Show global' : 'Show industry'}
                                </button>
                            </div>
                            <div class="standing-board-scroll">
                                <table class="standing-board-table">
                                    <thead>
                                        <tr>
                                            <th>Rank</th>
                                            <th>Name</th>
                                            <th>Industry</th>
                                            <th>Stance</th>
                                            <th>Net worth</th>
                                            <th>Race</th>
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
                                                <td class="whitespace-nowrap">
                                                    <CurrencyAmount
                                                        value={row.netWorth}
                                                        scaleAmount={row.netWorthRaw}
                                                        scaleTooltipMode={currencyScaleTooltipMode}
                                                    />
                                                </td>
                                                <td class="min-w-28">
                                                    <div class="h-1.5 rounded bg-slate-700/70">
                                                        <div
                                                            class="h-1.5 rounded {row.isYou
                                                                ? 'bg-emerald-400'
                                                                : 'bg-blue-400'}"
                                                            style={`width:${row.progressPct.toFixed(1)}%`}
                                                        ></div>
                                                    </div>
                                                    <div class="mt-0.5 text-[10px] text-slate-400">
                                                        {row.momentumDisplay}
                                                    </div>
                                                </td>
                                            </tr>
                                        {/each}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    {/if}
                </div>
            {/if}
            {#if industryRival}
                <div class="min-w-56 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-1.5">
                    <div class="text-[11px] tracking-wide text-amber-200/90 uppercase">Industry Rival</div>
                    <div class="text-sm font-medium text-amber-100">{industryRival.rival.name}</div>
                    <div class="text-xs text-amber-200/80">
                        Gap:
                        {industryRival.netWorthGap >= 0 ? '-' : '+'}
                        <CurrencyAmount
                            value={formatCurrency(Math.abs(industryRival.netWorthGap))}
                            scaleAmount={Math.abs(industryRival.netWorthGap)}
                            scaleTooltipMode={currencyScaleTooltipMode}
                        />
                        | Momentum delta: {industryRival.momentumDeltaPct >= 0 ? '-' : '+'}{Math.abs(
                            industryRival.momentumDeltaPct
                        ).toFixed(1)}%
                    </div>
                    <div class="mt-0.5 text-[11px] text-amber-100/80">{industryRival.suggestion}</div>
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
                <div class="px-3 py-1 text-sm text-gray-400" title="Bitcoin standard: all values in BTC">₿</div>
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
