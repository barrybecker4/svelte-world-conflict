<script lang="ts">
    import { onDestroy } from 'svelte';
    import { companyAndMacro, updateGameState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
    import { page } from '$app/stores';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { logger } from 'multiplayer-framework/shared';
    import { formatCurrency as formatCurrencyUtil, formatSharePrice as formatSharePriceUtil } from '$lib/utils/currencyFormatting';
    import { INDUSTRY_BUDGET_PREFERENCES, getEngMfgOutlierBelow, getMarketingOutlierBelow, getMinAdvisable } from '$lib/game/constants/industryBudgetPreferences';
    import DiscretionarySpendingSection from './DiscretionarySpendingSection.svelte';
    import AllocateWorkforceSection from './allocate/AllocateWorkforceSection.svelte';
    import AllocateLoanSection from './allocate/AllocateLoanSection.svelte';
    import AllocateBuybackSection from './allocate/AllocateBuybackSection.svelte';
    import AllocateDividendSection from './allocate/AllocateDividendSection.svelte';
    import { getEffectiveHumanSalary } from '$lib/game/company/formulas';
    import { WEEKS_PER_YEAR, getMaxHumanEmployeesPerCompany } from '$lib/game/constants/gameConstants';
    import { computeBuybackPreview, MIN_SHARES_OUTSTANDING } from '$lib/client/allocateHelpers';
    import { createWeeklyBudgetDraft } from '$lib/composables/allocate/useWeeklyBudgetDraft.svelte';

    /** EMA toward true smoothed discretionary so ticks (costs, cap, daily noise) do not swing the UI 10x. */
    const DISCRETIONARY_DISPLAY_SMOOTHING = 0.18;

    let company = $derived($companyAndMacro.company);
    let macro = $derived($companyAndMacro.macro);
    let mode = $derived($currencyMode);
    let gameId = $derived($page.params.gameId);
    let playerId = $derived(typeof window !== 'undefined' && gameId
        ? loadGameCreator(gameId)?.playerId || null
        : null);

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
            return;
        }
        const prev = displayDiscretionaryBudget;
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
    let formatSharePrice = $derived((amount: number | null | undefined) => formatSharePriceUtil(amount, macro, mode));

    let buybackAmount = $state<number>(0);
    let buybackError = $state<string | null>(null);
    let isBuybackSubmitting = $state(false);
    const maxBuybackAmount = $derived.by(() => {
        if (!company || company.sharePrice <= 0) return undefined;
        const maxSharesRetirable = Math.max(
            0,
            company.sharesOutstanding - MIN_SHARES_OUTSTANDING
        );
        const maxByShares = maxSharesRetirable * company.sharePrice;
        return Math.min(company.cash * 0.9, maxByShares, company.cash);
    });
    $effect(() => {
        const max = maxBuybackAmount;
        if (max != null && buybackAmount > max) buybackAmount = max;
    });
    const buybackPreview = $derived.by(() =>
        computeBuybackPreview(company, buybackAmount, MIN_SHARES_OUTSTANDING)
    );
    async function executeBuyback() {
        if (!gameId || !playerId || !company || company.status !== 'active') return;
        if (buybackAmount <= 0) { buybackError = 'Select an amount to spend'; return; }
        if (buybackAmount > company.cash) { buybackError = 'Insufficient cash'; return; }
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

    // Calculate projected workforce based on AI payroll percentage (human count capped at 1% of population)
    // Use smoothed discretionary so projection does not jump with weekly remaining or daily revenue.
    // When company/macro are briefly missing (e.g. during store updates), return last valid so numbers don't bounce to 0.
    const ZERO_PROJECTED = {
        humanCount: 0,
        cappedHumanCount: 0,
        aiCount: 0,
        totalPayroll: 0,
        humanPayroll: 0,
        aiPayroll: 0
    };
    let lastValidProjectedWorkforce = $state<typeof ZERO_PROJECTED>(ZERO_PROJECTED);
    let projectedWorkforce = $derived.by(() => {
        if (!company || !macro) return lastValidProjectedWorkforce;

        const payrollCategories =
            budgetForProjection.engineeringPercent + budgetForProjection.manufacturingPercent;
        const totalPayrollBudget = displayDiscretionaryBudget * (payrollCategories / 100);

        const hasRevenueSignal =
            (company.trailingAnnualRevenue ?? 0) > 0 ||
            (company.dailyRevenue ?? 0) > 0 ||
            (company.weeklyRevenue ?? 0) > 0;

        // If we briefly see zero discretionary while the company still has revenue, keep the last projection
        // so the UI does not flicker between 0 and realistic numbers (e.g. BTC standard, trailing not yet warm).
        if (
            payrollCategories > 0 &&
            totalPayrollBudget <= 0 &&
            lastValidProjectedWorkforce.totalPayroll > 0 &&
            company.status === 'active' &&
            hasRevenueSignal
        ) {
            return lastValidProjectedWorkforce;
        }

        const humanPayroll =
            totalPayrollBudget * (1 - budgetForProjection.aiPayrollPercent / 100);
        const aiPayroll = totalPayrollBudget * (budgetForProjection.aiPayrollPercent / 100);

        const effectiveAnnualSalary = getEffectiveHumanSalary(company, macro);
        const weeklySalary = effectiveAnnualSalary > 0 ? effectiveAnnualSalary / WEEKS_PER_YEAR : 0;
        const humanCount =
            humanPayroll > 0 && weeklySalary > 0 ? Math.floor(humanPayroll / weeklySalary) : 0;

        const maxHumanForCompany = getMaxHumanEmployeesPerCompany(macro.globalPopulation);
        const cappedHumanCount = Math.min(humanCount, maxHumanForCompany);

        const effectiveAICost = CorporateCalculator.calculateEffectiveAICostPerHumanEquivalent(
            company,
            macro
        );
        const weeklyAICost = effectiveAICost > 0 ? (effectiveAICost * 12) / 52 : 0;
        const aiCount = aiPayroll > 0 && weeklyAICost > 0 ? Math.floor(aiPayroll / weeklyAICost) : 0;

        const next = {
            humanCount,
            cappedHumanCount,
            aiCount,
            totalPayroll: totalPayrollBudget,
            humanPayroll,
            aiPayroll
        };
        return next;
    });
    $effect(() => {
        if (!company || !macro || !projectedWorkforce) return;
        const next = projectedWorkforce;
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
                class="sticky top-0 z-30 relative flex flex-wrap items-center justify-between gap-2 border-b border-gray-700/60 bg-gray-900 py-3 shadow-[0_4px_6px_-1px_rgba(0,0,0,0.35)] before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-4 before:bg-gray-900"
            >
                <h2 class="text-xl font-bold">Weekly Budget Allocation</h2>
                <span class="text-sm text-gray-400 min-h-[1.25rem]" aria-live="polite">
                    {#if company.status === 'active'}
                        {#if isSaving}
                            Saving…
                        {:else if showSaved}
                            <span class="text-green-400">Saved</span>
                        {/if}
                    {/if}
                </span>
            </div>

            {#if company.status !== 'active'}
                <div class="rounded bg-amber-900/30 border border-amber-700/50 text-amber-200 px-4 py-3 text-sm">
                    Your company is no longer active (e.g. bankrupt). Budget cannot be updated.
                </div>
            {/if}

            {#if showQualityRecoveryHint && qualityRecoveryThreshold != null}
                <div class="rounded bg-amber-900/30 border border-amber-700/50 text-amber-200 px-4 py-3 text-sm" role="status">
                    Raise Engineering + Manufacturing to at least {qualityRecoveryThreshold}% to stop quality decay; then R&D will restore quality.
                </div>
            {/if}
            {#if showBrandRecoveryHint && brandRecoveryThreshold != null}
                <div class="rounded bg-amber-900/30 border border-amber-700/50 text-amber-200 px-4 py-3 text-sm" role="status">
                    Raise Marketing to at least {brandRecoveryThreshold}% to stop brand decay; then marketing will restore brand strength.
                </div>
            {/if}

            <DiscretionarySpendingSection
            {budget}
            discretionaryBudget={displayDiscretionaryBudget}
            allocatedPercent={allocatedPercent}
            reservePercent={reservePercent}
            {formatCurrency}
            {normalizePercentages}
            industry={company.industry}
            currencyScaleTooltipMode={macro.monetaryStandard === 'bitcoin' ? 'compact' : 'usdFiat'}
            onBudgetChange={() => onBudgetChange()}
            company={company}
            macro={macro}
        />

        <AllocateWorkforceSection
            {budget}
            {projectedWorkforce}
            {company}
            {macro}
            {formatCurrency}
            onBudgetChange={() => onBudgetChange()}
        />
        <AllocateLoanSection
            {gameId}
            {playerId}
            {company}
            {macro}
            {formatCurrency}
        />
        <AllocateBuybackSection
            {company}
            {macro}
            {formatSharePrice}
            {formatCurrency}
            {buybackAmount}
            onBuybackAmountChange={(v) => (buybackAmount = v)}
            maxBuybackAmount={maxBuybackAmount}
            buybackPreview={buybackPreview}
            buybackError={buybackError}
            isBuybackSubmitting={isBuybackSubmitting}
            onExecuteBuyback={executeBuyback}
        />
        <AllocateDividendSection
            {company}
            {macro}
            {gameId}
            {playerId}
            {formatCurrency}
        />
        </div>
    </div>
{/if}
{#if !company || !macro}
    <div class="game-panel p-4">
        <div class="text-center text-gray-400">Loading budget data...</div>
    </div>
{/if}
