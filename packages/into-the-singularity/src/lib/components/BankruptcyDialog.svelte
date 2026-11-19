<script lang="ts">
    import type { Company, BankruptcyCause } from '#lib/game/types.js';
    import { formatGameDate } from '#lib/stores/gameState.js';
    import { formatCompactCurrency, type CurrencyScaleTooltipMode } from '#lib/utils/compactNumberFormatting.js';
    import { CurrencyAmount } from 'shared-ui';

    let {
        company = null,
        onClose = () => {},
        formatCurrency = (amount: number) => formatCompactCurrency(amount),
        formatSharePrice = (_amount: number) => '$0.00',
        currencyTooltipMode = 'usdFiat' as CurrencyScaleTooltipMode
    }: {
        company?: Company | null;
        onClose?: () => void;
        formatCurrency?: (amount: number) => string;
        formatSharePrice?: (amount: number) => string;
        /** Matches GameView formatCurrency: full fiat (K+) vs compact-only fallback. */
        currencyTooltipMode?: CurrencyScaleTooltipMode;
    } = $props();

    function getCauseTypeLabel(type: BankruptcyCause['type']): string {
        switch (type) {
            case 'player_action':
                return 'Your Actions';
            case 'other_player_action':
                return "Another Player's Actions";
            case 'macro_event':
                return 'Macroeconomic Event';
            case 'market_forces':
                return 'Market Forces';
            default:
                return 'Unknown';
        }
    }

    function getCauseTypeColor(type: BankruptcyCause['type']): string {
        switch (type) {
            case 'player_action':
                return 'text-yellow-400';
            case 'other_player_action':
                return 'text-orange-400';
            case 'macro_event':
                return 'text-red-400';
            case 'market_forces':
                return 'text-gray-400';
            default:
                return 'text-gray-400';
        }
    }

    function getCauseTypeIcon(type: BankruptcyCause['type']): string {
        switch (type) {
            case 'player_action':
                return '⚠️';
            case 'other_player_action':
                return '👥';
            case 'macro_event':
                return '🌍';
            case 'market_forces':
                return '📉';
            default:
                return '❓';
        }
    }

    let acknowledgeButton = $state<HTMLButtonElement | null>(null);

    $effect(() => {
        if (!company || company.status !== 'bankrupt') return;
        queueMicrotask(() => acknowledgeButton?.focus());
    });
</script>

{#if company && company.status === 'bankrupt' && company.bankruptcyCause}
    <div
        class="backdrop-none-sm fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/45"
        onclick={onClose}
        onkeydown={e => e.key === 'Escape' && onClose()}
        role="presentation"
    >
        <div
            class="mx-4 w-full max-w-2xl rounded-lg border-4 border-red-600 bg-gray-800 p-8 shadow-2xl"
            onclick={e => e.stopPropagation()}
            onkeydown={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="bankruptcy-title"
            tabindex="-1"
        >
            <div class="mb-6 flex items-center justify-between">
                <div class="flex items-center gap-3">
                    <div class="text-5xl">💀</div>
                    <h2 id="bankruptcy-title" class="text-3xl font-bold text-red-400">Company Bankrupt</h2>
                </div>
                <button
                    onclick={onClose}
                    class="text-3xl font-bold text-gray-400 transition-colors hover:text-white"
                    aria-label="Close"
                >
                    ×
                </button>
            </div>

            <div class="space-y-6">
                <div class="bg-opacity-30 rounded-lg border border-red-700 bg-red-900 p-4">
                    <p class="text-xl font-semibold text-red-200">
                        {#if company.isAI}
                            {company.name} (AI) has gone bankrupt. Share price is cleared to {formatSharePrice(0)}.
                        {:else}
                            {company.name} has gone bankrupt. Your share price dropped to {formatSharePrice(0)}, and you
                            are now out of the game.
                        {/if}
                    </p>
                </div>

                <div class="rounded-lg bg-gray-700 p-5">
                    <div class="mb-4 flex items-center gap-3">
                        <span class="text-2xl">{getCauseTypeIcon(company.bankruptcyCause.type)}</span>
                        <div>
                            <div class="text-sm tracking-wide text-gray-400 uppercase">Cause</div>
                            <div class="text-xl font-semibold {getCauseTypeColor(company.bankruptcyCause.type)}">
                                {getCauseTypeLabel(company.bankruptcyCause.type)}
                            </div>
                        </div>
                    </div>

                    <div class="leading-relaxed text-gray-300">
                        {company.bankruptcyCause.description}
                    </div>

                    {#if company.bankruptcyCause.details}
                        <div class="mt-4 space-y-2 border-t border-gray-600 pt-4 text-sm text-gray-300">
                            {#if company.bankruptcyCause.details.mechanism === 'valuation_zero'}
                                <div>
                                    <span class="font-semibold text-gray-400">Mechanism:</span> operating market cap hit zero
                                </div>
                            {:else if company.bankruptcyCause.details.mechanism === 'share_price_delisting'}
                                <div>
                                    <span class="font-semibold text-gray-400">Mechanism:</span> automatic delisting (share
                                    price)
                                </div>
                            {/if}
                            {#if company.bankruptcyCause.details.rawValuation != null}
                                <div>
                                    <span class="font-semibold text-gray-400">Implied value (model):</span>
                                    <CurrencyAmount
                                        value={formatCompactCurrency(company.bankruptcyCause.details.rawValuation)}
                                        scaleAmount={company.bankruptcyCause.details.rawValuation}
                                        scaleTooltipMode="compact"
                                    />
                                </div>
                            {/if}
                            {#if company.bankruptcyCause.details.previousValuation != null && company.bankruptcyCause.details.mechanism === 'valuation_zero'}
                                <div>
                                    <span class="font-semibold text-gray-400">Prior market cap:</span>
                                    <CurrencyAmount
                                        value={formatCompactCurrency(company.bankruptcyCause.details.previousValuation)}
                                        scaleAmount={company.bankruptcyCause.details.previousValuation}
                                        scaleTooltipMode="compact"
                                    />
                                </div>
                            {/if}
                            {#if company.bankruptcyCause.details.sharePrice != null}
                                <div>
                                    <span class="font-semibold text-gray-400">Share price at failure:</span>
                                    {formatSharePrice(company.bankruptcyCause.details.sharePrice)}
                                </div>
                            {/if}
                            {#if company.bankruptcyCause.details.baselineSharePrice != null}
                                <div>
                                    <span class="font-semibold text-gray-400">Baseline share price:</span>
                                    {formatSharePrice(company.bankruptcyCause.details.baselineSharePrice)}
                                </div>
                            {/if}
                            {#if company.bankruptcyCause.details.annualOperatingCosts != null}
                                <div>
                                    <span class="font-semibold text-gray-400"
                                        >Annualized operating costs (approx.):</span
                                    >
                                    <CurrencyAmount
                                        value={formatCompactCurrency(
                                            company.bankruptcyCause.details.annualOperatingCosts
                                        )}
                                        scaleAmount={company.bankruptcyCause.details.annualOperatingCosts}
                                        scaleTooltipMode="compact"
                                    />
                                </div>
                            {/if}
                            {#if company.bankruptcyCause.details.cash != null}
                                <div>
                                    <span class="font-semibold text-gray-400">Cash:</span>
                                    <CurrencyAmount
                                        value={formatCompactCurrency(company.bankruptcyCause.details.cash)}
                                        scaleAmount={company.bankruptcyCause.details.cash}
                                        scaleTooltipMode="compact"
                                    />
                                </div>
                            {/if}
                            {#if company.bankruptcyCause.details.netCash != null}
                                <div>
                                    <span class="font-semibold text-gray-400">Net cash:</span>
                                    <CurrencyAmount
                                        value={formatCompactCurrency(company.bankruptcyCause.details.netCash)}
                                        scaleAmount={company.bankruptcyCause.details.netCash}
                                        scaleTooltipMode="compact"
                                    />
                                </div>
                            {/if}
                            {#if company.bankruptcyCause.details.portfolioValue != null}
                                <div>
                                    <span class="font-semibold text-gray-400">Marked portfolio (pre-bankruptcy):</span>
                                    <CurrencyAmount
                                        value={formatCompactCurrency(company.bankruptcyCause.details.portfolioValue)}
                                        scaleAmount={company.bankruptcyCause.details.portfolioValue}
                                        scaleTooltipMode="compact"
                                    />
                                </div>
                            {/if}
                            {#if company.bankruptcyCause.details.playerName}
                                <div>
                                    <span class="font-semibold text-gray-400">Involved player:</span>
                                    {company.bankruptcyCause.details.playerName}
                                </div>
                            {/if}
                            {#if company.bankruptcyCause.details.eventName}
                                <div>
                                    <span class="font-semibold text-gray-400">Event:</span>
                                    {company.bankruptcyCause.details.eventName}
                                </div>
                            {/if}
                            {#if company.bankruptcyCause.details.actionType}
                                <div>
                                    <span class="font-semibold text-gray-400">Action type:</span>
                                    {company.bankruptcyCause.details.actionType}
                                </div>
                            {/if}
                        </div>
                    {/if}
                </div>

                <div class="rounded-lg bg-gray-700 p-4">
                    <h3 class="mb-3 text-lg font-semibold text-gray-300">Final Company Status</h3>
                    <div class="grid grid-cols-2 gap-4 text-sm">
                        <div>
                            <div class="text-gray-400">Final Valuation</div>
                            <div class="font-semibold text-red-400">{formatSharePrice(0)}</div>
                        </div>
                        <div>
                            <div class="text-gray-400">Final Share Price</div>
                            <div class="font-semibold text-red-400">{formatSharePrice(0)}</div>
                        </div>
                        <div>
                            <div class="text-gray-400">Final Cash</div>
                            <div class="text-gray-300">
                                <CurrencyAmount
                                    value={formatCurrency(company.cash)}
                                    scaleAmount={company.cash}
                                    scaleTooltipMode={currencyTooltipMode}
                                />
                            </div>
                        </div>
                        <div>
                            <div class="text-gray-400">Total Debt</div>
                            <div class="text-gray-300">
                                <CurrencyAmount
                                    value={formatCurrency(company.totalDebt ?? 0)}
                                    scaleAmount={company.totalDebt ?? 0}
                                    scaleTooltipMode={currencyTooltipMode}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <div class="flex justify-end pt-4">
                    <button
                        bind:this={acknowledgeButton}
                        type="button"
                        data-testid="event-acknowledge"
                        onclick={onClose}
                        class="rounded-lg bg-red-600 px-8 py-3 text-lg font-semibold ring-2 ring-red-200/40 ring-offset-2 ring-offset-gray-800 transition-colors hover:bg-red-700"
                    >
                        Acknowledge
                    </button>
                </div>
            </div>
        </div>
    </div>
{/if}

<style>
    /* Ensure dialog is above other modals */
    :global(.bankruptcy-dialog) {
        z-index: 9999;
    }
</style>
