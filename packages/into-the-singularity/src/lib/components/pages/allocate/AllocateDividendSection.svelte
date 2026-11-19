<script lang="ts">
    import { onDestroy } from 'svelte';
    import type { Company, MacroState } from '#lib/game/types.js';
    import { MetricTooltip, CurrencyAmount } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';
    import {
        MAX_DIVIDEND_RATE_PERCENT,
        computeLiquidTreasury,
        computeWeeklyNetIncome,
        isCompanyInDistressForDividends
    } from '#lib/game/company/dividendRules.js';

    interface Props {
        company: Company;
        macro: MacroState | null;
        gameId: string | undefined;
        playerId: string | null;
        formatCurrency: (amount: number | null | undefined) => string;
        embedded?: boolean;
    }

    const TOOLTIP_DIVIDEND = `Dividend rate: percentage of weekly net income paid out each week to shareholders (you + anyone holding stake in your company from a stake purchase). Returns capital to shareholders without diluting equity, but reduces cash runway for R&D and other investments. Range 0–${MAX_DIVIDEND_RATE_PERCENT}%, default 0. Forced to 0 while the company is in liquidity distress (negative liquid treasury).`;

    const SAVE_DEBOUNCE_MS = 500;

    let { company, macro, gameId, playerId, formatCurrency, embedded = false }: Props = $props();

    let rate = $state(0);
    let isSaving = $state(false);
    let lastError = $state<string | null>(null);
    let saveTimer: ReturnType<typeof setTimeout> | null = null;

    let lastServerDividendRate = $state(0);
    let lastCompanyId: string | null = null;

    $effect(() => {
        if (!company) return;
        const live = company.dividendRate ?? 0;
        if (lastCompanyId !== company.id) {
            lastCompanyId = company.id;
            lastServerDividendRate = live;
            rate = live;
            return;
        }
        if (Math.abs(live - lastServerDividendRate) > 0.001 && !isSaving) {
            lastServerDividendRate = live;
            rate = live;
        }
    });

    const inDistress = $derived(company ? isCompanyInDistressForDividends(company) : false);

    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const currencyScaleMode = $derived(isBitcoinStandard ? ('compact' as const) : ('usdFiat' as const));

    const weeklyNetIncome = $derived(company ? computeWeeklyNetIncome(company) : 0);
    const projectedPayout = $derived(weeklyNetIncome > 0 ? weeklyNetIncome * (rate / 100) : 0);

    const distressSliderTooltip = $derived.by(() => {
        if (!company || !inDistress) return '';
        const cash = company.cash ?? 0;
        const btcTreasury = company.portfolio?.bitcoin ?? 0;
        const creditLine = company.creditLine ?? 0;
        const creditUsed = company.creditUsed ?? 0;
        const unusedCredit = Math.max(0, creditLine - creditUsed);
        const liquid = computeLiquidTreasury(company);
        return [
            'The dividend slider is disabled because the company is in liquidity distress.',
            '',
            'Liquid treasury is cash plus Bitcoin held in treasury plus unused credit on your line. It is negative right now, so committing to shareholder payouts is blocked.',
            '',
            `Current breakdown: cash ${formatCurrency(cash)}, BTC treasury ${formatCurrency(btcTreasury)}, unused credit ${formatCurrency(unusedCredit)} → total liquid treasury ${formatCurrency(liquid)}.`,
            '',
            'To enable dividends again, bring liquid treasury to zero or above: increase cash (revenue, financing), add to BTC treasury, pay down drawn credit, expand the credit line, or a mix of these.'
        ].join('\n');
    });

    const helperText = $derived.by(() => {
        if (inDistress) {
            return 'Slider disabled: liquid treasury is negative. Hover over the slider for details.';
        }
        if (weeklyNetIncome <= 0) {
            return 'No payout this week — net income is non-positive. Paid proportionally to shareholders; the founder share stays with the company.';
        }
        return 'Paid proportionally to shareholders; the founder share stays with the company.';
    });

    function clearTimer() {
        if (saveTimer == null) return;
        clearTimeout(saveTimer);
        saveTimer = null;
    }

    function scheduleSave() {
        clearTimer();
        saveTimer = setTimeout(() => {
            saveTimer = null;
            void flushSave();
        }, SAVE_DEBOUNCE_MS);
    }

    async function flushSave() {
        if (!gameId || !playerId || !company || company.status !== 'active') return;
        if (isSaving) {
            scheduleSave();
            return;
        }
        isSaving = true;
        lastError = null;
        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'dividend_rate_update', playerId, data: { rate } })
            });
            if (!response.ok) {
                const body = (await response.json().catch(() => ({}))) as { error?: string };
                lastError = body.error ?? `Request failed (${response.status})`;
            }
        } catch (error) {
            logger.error('Dividend rate update failed:', error);
            lastError = 'Request failed. Please try again.';
        } finally {
            isSaving = false;
        }
    }

    function handleInput(e: Event) {
        const target = e.target as HTMLInputElement;
        const next = parseFloat(target.value);
        if (!Number.isFinite(next)) return;
        rate = Math.max(0, Math.min(MAX_DIVIDEND_RATE_PERCENT, next));
        scheduleSave();
    }

    onDestroy(() => {
        clearTimer();
        if (gameId && playerId && company?.status === 'active') void flushSave();
    });
</script>

{#if company?.status === 'active'}
    <div class={embedded ? 'border-t border-gray-700/60 py-4' : 'game-panel p-4'}>
        {#if embedded}
            <MetricTooltip text={TOOLTIP_DIVIDEND}>
                {#snippet children()}
                    <h3 class="mb-3 cursor-help text-sm font-semibold">Dividend rate</h3>
                {/snippet}
            </MetricTooltip>
        {:else}
            <h3 class="mb-2 text-lg font-semibold">Dividend rate</h3>
        {/if}

        <div class="mb-1 flex flex-wrap items-baseline justify-between gap-2">
            <label for="dividend-rate" class="text-xs font-medium">
                Weekly payout rate: {rate.toFixed(1)}%
            </label>
            <span class="shrink-0 text-xs text-gray-400">
                Last week would've paid
                <CurrencyAmount
                    value={formatCurrency(projectedPayout)}
                    scaleAmount={projectedPayout}
                    scaleTooltipMode={currencyScaleMode}
                />
            </span>
        </div>

        <div class="dividend-rate-slider-wrap w-full">
            {#if inDistress}
                <MetricTooltip text={distressSliderTooltip} placement="bottom">
                    {#snippet children()}
                        <span class="block w-full min-w-0 cursor-not-allowed">
                            <input
                                id="dividend-rate"
                                type="range"
                                min="0"
                                max={MAX_DIVIDEND_RATE_PERCENT}
                                step="0.1"
                                value={rate}
                                disabled={true}
                                aria-describedby="dividend-rate-distress-desc"
                                class="w-full opacity-70"
                            />
                        </span>
                    {/snippet}
                </MetricTooltip>
            {:else}
                <input
                    id="dividend-rate"
                    type="range"
                    min="0"
                    max={MAX_DIVIDEND_RATE_PERCENT}
                    step="0.1"
                    value={rate}
                    oninput={handleInput}
                    class="w-full"
                />
            {/if}
        </div>

        <div class="mt-1 space-y-0.5 text-xs text-gray-500">
            <p class={inDistress ? 'text-amber-400' : ''} id={inDistress ? 'dividend-rate-distress-desc' : undefined}>
                {helperText}
            </p>
            {#if lastError}
                <p class="text-red-400">{lastError}</p>
            {/if}
        </div>
    </div>
{/if}

<style>
    .dividend-rate-slider-wrap :global(.metric-tooltip-container-inline) {
        display: block;
        width: 100%;
    }
    .dividend-rate-slider-wrap :global(.metric-tooltip-trigger-inline) {
        display: block;
        width: 100%;
    }
</style>
