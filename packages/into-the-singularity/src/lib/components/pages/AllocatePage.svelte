<script lang="ts">
    import { onDestroy } from 'svelte';
    import { companyAndMacro, updateGameState } from '#lib/stores/gameState.js';
    import { currencyMode } from '#lib/stores/currencyDisplay.js';
    import { CorporateCalculator } from '#lib/game/company/CorporateCalculator.js';
    import { page } from '$app/stores';
    import { loadGameCreator } from '#lib/client/stores/clientStorage.js';
    import { logger } from 'multiplayer-framework/shared';
    import { formatCurrency as formatCurrencyUtil } from '#lib/utils/currencyFormatting.js';
    import {
        INDUSTRY_BUDGET_PREFERENCES,
        getEngMfgOutlierBelow,
        getMarketingOutlierBelow,
        getMinAdvisable
    } from '#lib/game/constants/industryBudgetPreferences.js';
    import { CurrencyAmount } from 'shared-ui';
    import DiscretionarySpendingSection from './DiscretionarySpendingSection.svelte';
    import AllocateWorkforceSection from './allocate/AllocateWorkforceSection.svelte';
    import AllocateAdvancedSection from './allocate/AllocateAdvancedSection.svelte';
    import {
        ZERO_PROJECTED_WORKFORCE,
        computeProjectedWorkforce,
        isFiniteProjectedWorkforce,
        shouldHoldWorkforceProjection
    } from '#lib/game/company/budget/workforceAllocationProjection.js';
    import { computeBuybackPreview, MIN_SHARES_OUTSTANDING } from '#lib/client/allocateHelpers.js';
    import { createWeeklyBudgetDraft } from '#lib/composables/allocate/useWeeklyBudgetDraft.svelte';

    /** EMA toward true smoothed discretionary so ticks (costs, cap, daily noise) do not swing the UI 10x. */
    const DISCRETIONARY_DISPLAY_SMOOTHING = 0.18;

    let company = $derived($companyAndMacro.company);
    let macro = $derived($companyAndMacro.macro);
    let mode = $derived($currencyMode);
    let gameId = $derived($page.params.gameId);
    let playerId = $derived(typeof window !== 'undefined' && gameId ? loadGameCreator(gameId)?.playerId || null : null);

    const draft = createWeeklyBudgetDraft({
        getCompany: () => company,
        getGameId: () => gameId,
        getPlayerId: () => playerId,
        applyServerState: (state, meta) => {
            if (playerId) updateGameState(state, playerId, gameId, meta);
        }
    });

    let budget = $derived(draft.budget);
    let budgetForProjection = $derived(draft.budgetForProjection);
    let allocatedPercent = $derived(draft.allocatedPercent);
    let reservePercent = $derived(draft.reservePercent);
    let isSaving = $derived(draft.isSaving);
    let showSaved = $derived(draft.showSaved);

    function onBudgetChange() {
        draft.onChange();
    }

    function normalizePercentages() {
        draft.normalize();
    }

    // Full weekly envelope (trailing revenue / 52 − fixed costs), not weeklyBudgetRemaining.
    let displayDiscretionaryBudget = $state(0);
    let discretionarySmoothCompanyId = $state<string | null>(null);
    let lastValidProjectedWorkforce = $state(ZERO_PROJECTED_WORKFORCE);
    $effect.pre(() => {
        if (!company || !macro) {
            if (!company) {
                displayDiscretionaryBudget = 0;
                discretionarySmoothCompanyId = null;
            }
            return;
        }
        const target = CorporateCalculator.calculateSmoothedWeeklyDiscretionary(company, macro);
        if (!Number.isFinite(target)) return;
        if (discretionarySmoothCompanyId !== company.id) {
            discretionarySmoothCompanyId = company.id;
            displayDiscretionaryBudget = target;
            lastValidProjectedWorkforce = ZERO_PROJECTED_WORKFORCE;
            return;
        }
        const prev = displayDiscretionaryBudget;
        const hasRevenueSignal =
            (company.trailingAnnualRevenue ?? 0) > 0 ||
            (company.dailyRevenue ?? 0) > 0 ||
            (company.weeklyRevenue ?? 0) > 0;
        if (target <= 0 && prev > 0 && company.status === 'active' && hasRevenueSignal) {
            return;
        }
        displayDiscretionaryBudget = prev + (target - prev) * DISCRETIONARY_DISPLAY_SMOOTHING;
    });

    const qualityRecoveryThreshold = $derived.by(() => {
        if (!company?.industry) return null;
        const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
        const engMin = getMinAdvisable(prefs.engineeringGuidance, 10);
        const mfgMin = getMinAdvisable(prefs.manufacturingGuidance, 3);
        return Math.max(getEngMfgOutlierBelow(prefs), engMin + mfgMin);
    });
    const showQualityRecoveryHint = $derived(
        company?.status === 'active' && company.productQuality < 20 && qualityRecoveryThreshold != null
    );

    const brandRecoveryThreshold = $derived.by(() => {
        if (!company?.industry) return null;
        const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
        const mktMin = getMinAdvisable(prefs.marketingGuidance, 5);
        return Math.max(getMarketingOutlierBelow(prefs), mktMin);
    });
    const showBrandRecoveryHint = $derived(
        company?.status === 'active' && company.brandStrength < 20 && brandRecoveryThreshold != null
    );

    // Reactive currency formatter - updates when mode changes
    let formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));

    let buybackAmount = $state<number>(0);
    let buybackError = $state<string | null>(null);
    let isBuybackSubmitting = $state(false);
    const maxBuybackAmount = $derived.by(() => {
        if (!company || company.sharePrice <= 0) return undefined;
        const maxSharesRetirable = Math.max(0, company.sharesOutstanding - MIN_SHARES_OUTSTANDING);
        const maxByShares = maxSharesRetirable * company.sharePrice;
        return Math.min(company.cash * 0.9, maxByShares, company.cash);
    });
    $effect(() => {
        const max = maxBuybackAmount;
        if (max != null && buybackAmount > max) buybackAmount = max;
    });
    const buybackPreview = $derived.by(() => computeBuybackPreview(company, buybackAmount, MIN_SHARES_OUTSTANDING));
    async function executeBuyback() {
        if (!gameId || !playerId || !company || company.status !== 'active') return;
        if (buybackAmount <= 0) {
            buybackError = 'Select an amount to spend';
            return;
        }
        if (buybackAmount > company.cash) {
            buybackError = 'Insufficient cash';
            return;
        }
        buybackError = null;
        isBuybackSubmitting = true;
        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'stock_buyback', playerId, data: { amount: buybackAmount } })
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                buybackError = (data as { error?: string }).error ?? 'Buyback failed';
                return;
            }
            buybackAmount = 0;
        } catch (error) {
            logger.error('Buyback error:', error);
            buybackError = 'Request failed';
        } finally {
            isBuybackSubmitting = false;
        }
    }

    // Projected workforce from smoothed discretionary; hold last valid across transient 0/NaN ticks.
    let projectedWorkforce = $derived.by(() => {
        if (!company || !macro) return lastValidProjectedWorkforce;

        const payrollCategories = budgetForProjection.engineeringPercent + budgetForProjection.manufacturingPercent;
        const totalPayrollBudget = displayDiscretionaryBudget * (payrollCategories / 100);

        if (
            shouldHoldWorkforceProjection(payrollCategories, totalPayrollBudget, lastValidProjectedWorkforce, company)
        ) {
            return lastValidProjectedWorkforce;
        }

        const next = computeProjectedWorkforce(company, macro, budgetForProjection, displayDiscretionaryBudget);
        if (!isFiniteProjectedWorkforce(next)) {
            return lastValidProjectedWorkforce;
        }
        return next;
    });
    $effect(() => {
        if (!company || !macro) return;
        const next = projectedWorkforce;
        if (!isFiniteProjectedWorkforce(next) || next.totalPayroll <= 0) return;
        const prev = lastValidProjectedWorkforce;
        if (
            next.totalPayroll !== prev.totalPayroll ||
            next.humanCount !== prev.humanCount ||
            next.cappedHumanCount !== prev.cappedHumanCount ||
            next.aiCount !== prev.aiCount
        ) {
            lastValidProjectedWorkforce = next;
        }
    });

    onDestroy(() => {
        draft.flushOnUnmountIfDirty();
    });
</script>

{#if company && macro}
    <div class="flex flex-col">
        <div class="space-y-4 pb-8">
            <!-- pt-0 on scroll column for allocate: opaque sticky + ::before bleed cover scrolled lines (e.g. Allocated %) -->
            <div
                class="relative sticky top-0 z-30 border-b border-gray-700/60 bg-gray-900 py-3 shadow-[0_4px_6px_-1px_rgba(0,0,0,0.35)] before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-4 before:bg-gray-900"
            >
                <div class="flex flex-wrap items-start justify-between gap-2">
                    <div class="min-w-0">
                        <h2 class="text-xl font-bold">Weekly Budget Allocation</h2>
                        <p class="mt-1 text-xs text-gray-400">
                            Available discretionary budget:
                            <CurrencyAmount
                                value={formatCurrency(displayDiscretionaryBudget)}
                                scaleAmount={displayDiscretionaryBudget}
                                scaleTooltipMode={macro.monetaryStandard === 'bitcoin' ? 'compact' : 'usdFiat'}
                            />
                            <span class={allocatedPercent > 100 ? 'text-red-400' : ''}>
                                · Allocated {allocatedPercent.toFixed(1)}%
                                {allocatedPercent > 100 ? '(exceeds 100%)' : ''}
                                · Reserve {reservePercent.toFixed(1)}%
                            </span>
                        </p>
                    </div>
                    <span class="min-h-[1.25rem] shrink-0 text-sm text-gray-400" aria-live="polite">
                        {#if company.status === 'active'}
                            {#if isSaving}
                                Saving…
                            {:else if showSaved}
                                <span class="text-green-400">Saved</span>
                            {/if}
                        {/if}
                    </span>
                </div>
            </div>

            {#if company.status !== 'active'}
                <div class="rounded border border-amber-700/50 bg-amber-900/30 px-4 py-3 text-sm text-amber-200">
                    Your company is no longer active (e.g. bankrupt). Budget cannot be updated.
                </div>
            {/if}

            {#if showQualityRecoveryHint && qualityRecoveryThreshold != null}
                <div
                    class="rounded border border-amber-700/50 bg-amber-900/30 px-4 py-3 text-sm text-amber-200"
                    role="status"
                >
                    Raise Engineering + Manufacturing to at least {qualityRecoveryThreshold}% to stop quality decay;
                    then R&D will restore quality.
                </div>
            {/if}
            {#if showBrandRecoveryHint && brandRecoveryThreshold != null}
                <div
                    class="rounded border border-amber-700/50 bg-amber-900/30 px-4 py-3 text-sm text-amber-200"
                    role="status"
                >
                    Raise Marketing to at least {brandRecoveryThreshold}% to stop brand decay; then marketing will
                    restore brand strength.
                </div>
            {/if}

            <DiscretionarySpendingSection
                {budget}
                discretionaryBudget={displayDiscretionaryBudget}
                {formatCurrency}
                {normalizePercentages}
                industry={company.industry}
                currencyScaleTooltipMode={macro.monetaryStandard === 'bitcoin' ? 'compact' : 'usdFiat'}
                onBudgetChange={() => onBudgetChange()}
                {company}
                {macro}
            />

            <AllocateWorkforceSection
                {budget}
                {projectedWorkforce}
                {company}
                {macro}
                {formatCurrency}
                onBudgetChange={() => onBudgetChange()}
            />
            <AllocateAdvancedSection
                {gameId}
                {playerId}
                {company}
                {macro}
                {formatCurrency}
                {buybackAmount}
                onBuybackAmountChange={v => (buybackAmount = v)}
                {maxBuybackAmount}
                {buybackPreview}
                {buybackError}
                {isBuybackSubmitting}
                onExecuteBuyback={executeBuyback}
            />
        </div>
    </div>
{/if}
{#if !company || !macro}
    <div class="game-panel p-4">
        <div class="text-center text-gray-400">Loading budget data...</div>
    </div>
{/if}
