<script lang="ts">
    import { CurrencyAmount } from 'shared-ui';
    import type { GameState, Company, MacroState } from '$lib/game/types';
    import { formatBitcoinAmountOrThrow } from '$lib/game/utils/currencyDisplay';

    interface Props {
        gameStateData: GameState;
        company: Company | null;
        macro: MacroState | null;
        formatGameDate: (date: Date | string) => string;
        requestedTimeRate: number;
        actualTimeRate: number;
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
        onOpenPolicyModal: () => void;
        playClick?: () => void;
    }

    let {
        gameStateData,
        company,
        macro,
        formatGameDate,
        requestedTimeRate,
        actualTimeRate,
        onTimeRateChange,
        formatCurrency,
        toggleCurrencyMode,
        currencyMode,
        pendingPolicyQuestion,
        policyNeedsYourVote = true,
        policyCountdownLabel,
        showPolicyModal,
        onOpenPolicyModal,
        playClick
    }: Props = $props();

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
</script>

<div class="bg-gray-800 border-b border-gray-700 p-3">
    <div class="flex items-center justify-between">
        <div class="flex items-center gap-4">
            <div>
                <div class="text-sm text-gray-400">Date</div>
                <div class="text-lg font-semibold">{formatGameDate(gameStateData.currentDate)}</div>
            </div>
            <div>
                <div class="text-sm text-gray-400">Time Rate</div>
                <div class="flex flex-col gap-1">
                    <div class="flex items-center gap-2">
                        <input
                            type="range"
                            min="0"
                            max="10"
                            step="0.1"
                            value={requestedTimeRate}
                            oninput={onTimeRateChange}
                            class="w-32"
                        />
                        <span class="text-sm">Requested: {requestedTimeRate.toFixed(1)} days/sec</span>
                    </div>
                    <div class="text-xs text-gray-500 ml-36">
                        Actual: {actualTimeRate.toFixed(1)} days/sec
                    </div>
                </div>
            </div>
        </div>
        <div class="flex items-center gap-4">
            <div>
                <div class="text-sm text-gray-400">Cash</div>
                <div class="text-lg font-semibold"><CurrencyAmount value={macro?.monetaryStandard === 'bitcoin' ? formatBitcoinAmountOrThrow(company?.cash ?? 0, macro, 'Cash') : formatCurrency(company?.cash || 0)} /></div>
            </div>
            <div>
                <div class="text-sm text-gray-400">Net Worth</div>
                <div class="text-lg font-semibold"><CurrencyAmount value={macro?.monetaryStandard === 'bitcoin' ? formatBitcoinAmountOrThrow(company?.netWorth ?? 0, macro, 'Net worth') : formatCurrency(company?.netWorth || 0)} /></div>
            </div>
            {#if rankLabel}
                <div>
                    <div class="text-sm text-gray-400">Standing</div>
                    <div class="text-base font-medium {rankLabel === 'Leading' ? 'text-emerald-400' : 'text-gray-300'}">{rankLabel}</div>
                </div>
            {/if}
            {#if macro?.monetaryStandard !== 'bitcoin'}
                <div>
                    <button
                        onclick={() => {
                            playClick?.();
                            toggleCurrencyMode();
                        }}
                        class="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded text-sm font-medium transition-colors"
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
                    class="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 rounded font-medium"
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
