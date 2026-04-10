<script lang="ts">
    import { onDestroy } from 'svelte';
    import { companyAndMacro, updateGameState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
    import { page } from '$app/stores';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type { GameStateData, WeeklyBudget } from '$lib/game/types';
    import { logger } from 'multiplayer-framework/shared';
    import { formatCurrency as formatCurrencyUtil, formatSharePrice as formatSharePriceUtil } from '$lib/utils/currencyFormatting';
    import { INDUSTRY_BUDGET_PREFERENCES, getEngMfgOutlierBelow, getMarketingOutlierBelow, getMinAdvisable } from '$lib/game/constants/industryBudgetPreferences';
    import DiscretionarySpendingSection from './DiscretionarySpendingSection.svelte';
    import AllocateWorkforceSection from './allocate/AllocateWorkforceSection.svelte';
    import AllocateLoanSection from './allocate/AllocateLoanSection.svelte';
    import AllocateBuybackSection from './allocate/AllocateBuybackSection.svelte';
    import { getEffectiveHumanSalary } from '$lib/game/company/formulas';
    import { WEEKS_PER_YEAR, getMaxHumanEmployeesPerCompany } from '$lib/game/constants/gameConstants';
    import {
        computeBuybackPreview,
        normalizeBudgetPercentages,
        MIN_SHARES_OUTSTANDING,
        weeklyBudgetEquals
    } from '$lib/client/allocateHelpers';
    import { setOnboardingProgress } from '$lib/client/feedback/onboardingProgress';

    /** EMA toward true smoothed discretionary so ticks (costs, cap, daily noise) do not swing the UI 10x. */
    const DISCRETIONARY_DISPLAY_SMOOTHING = 0.18;
    const BUDGET_SAVE_DEBOUNCE_MS = 500;
    const SAVED_INDICATOR_MS = 2000;

    let company = $derived($companyAndMacro.company);
    let macro = $derived($companyAndMacro.macro);
    let mode = $derived($currencyMode);
    let gameId = $derived($page.params.gameId);
    let playerId = $derived(typeof window !== 'undefined' && gameId
        ? loadGameCreator(gameId)?.playerId || null
        : null);

    // Budget state
    let budget = $state<WeeklyBudget>({
        rdPercent: 0,
        marketingPercent: 0,
        engineeringPercent: 0,
        manufacturingPercent: 0,
        aiPayrollPercent: 0,
        hiringPlan: {
            humans: 0,
            aiAssistants: 0,
            aiWorkers: 0,
            aiManagers: 0,
            aiExecutives: 0
        },
        investmentOrders: [],
        loanRequest: 0,
        loanRepayment: 0
    });

    let isSaving = $state(false);
    let showSaved = $state(false);
    let budgetSaveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    let saveAgainAfterCurrent = false;
    let savedIndicatorClearTimer: ReturnType<typeof setTimeout> | null = null;
    let hasUserModified = $state(false);
    let lastCompanyId = $state<string | null>(null);
    /** After save we skip syncing from company until server state matches (avoids slider flicker). */
    let justSubmitted = $state(false);
    /** When the action response did not include gameState, wait until store matches this snapshot. */
    let pendingBudgetAck = $state<WeeklyBudget | null>(null);

    // Initialize budget from company before paint so sliders and projections never flash all-zero.
    // WebSocket updates still merge in when the user has not edited and we are not in the post-submit hold.
    $effect.pre(() => {
        if (!company) return;
        const currentCompanyId = company.id;
        if (
            lastCompanyId === null ||
            lastCompanyId !== currentCompanyId ||
            (!hasUserModified && !justSubmitted && !pendingBudgetAck)
        ) {
            const wb = company.weeklyBudget;
            budget = {
                ...wb,
                aiPayrollPercent: wb.aiPayrollPercent ?? 0
            };
            lastCompanyId = currentCompanyId;
            hasUserModified = false;
        }
    });

    /**
     * Percents for workforce projection: live server budget while the user is not editing,
     * so the derived value never reads stale zeros before $effect.pre copies weeklyBudget into $state.
     */
    const budgetForProjection = $derived.by((): WeeklyBudget => {
        if (!company) return budget;
        if (hasUserModified || justSubmitted || pendingBudgetAck) return budget;
        const wb = company.weeklyBudget;
        return {
            ...wb,
            aiPayrollPercent: wb.aiPayrollPercent ?? 0
        };
    });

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

    // Sum of the four allocation buckets only; reserve is derived as leftover
    let allocatedPercent = $derived(budget.rdPercent + budget.marketingPercent +
        budget.engineeringPercent + budget.manufacturingPercent);

    let reservePercent = $derived(Math.max(0, 100 - allocatedPercent));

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

    function clearSavedIndicatorTimer() {
        if (savedIndicatorClearTimer == null) return;
        clearTimeout(savedIndicatorClearTimer);
        savedIndicatorClearTimer = null;
    }

    function showSavedBriefly() {
        clearSavedIndicatorTimer();
        showSaved = true;
        savedIndicatorClearTimer = setTimeout(() => {
            showSaved = false;
            savedIndicatorClearTimer = null;
        }, SAVED_INDICATOR_MS);
    }

    function clearBudgetSaveDebounce() {
        if (budgetSaveDebounceTimer == null) return;
        clearTimeout(budgetSaveDebounceTimer);
        budgetSaveDebounceTimer = null;
    }

    function scheduleDebouncedBudgetSave() {
        clearBudgetSaveDebounce();
        budgetSaveDebounceTimer = setTimeout(() => {
            budgetSaveDebounceTimer = null;
            void flushBudgetSave();
        }, BUDGET_SAVE_DEBOUNCE_MS);
    }

    function onBudgetChange() {
        hasUserModified = true;
        showSaved = false;
        clearSavedIndicatorTimer();
        justSubmitted = false;
        pendingBudgetAck = null;
        if (isSaving) saveAgainAfterCurrent = true;
        scheduleDebouncedBudgetSave();
    }

    async function flushBudgetSave() {
        if (!company || !gameId || !playerId || company.status !== 'active') return;

        if (isSaving) {
            saveAgainAfterCurrent = true;
            return;
        }

        const sumFour =
            budget.rdPercent + budget.marketingPercent + budget.engineeringPercent + budget.manufacturingPercent;
        if (sumFour > 100) {
            budget = normalizeBudgetPercentages(budget);
        }

        isSaving = true;
        try {
            const payload = JSON.parse(JSON.stringify(budget)) as WeeklyBudget;
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'budget_update',
                    playerId,
                    data: payload
                })
            });

            const body = (await response.json().catch(() => ({}))) as {
                error?: string;
                gameState?: GameStateData;
            };

            if (!response.ok) {
                const message = body?.error ?? `Request failed (${response.status})`;
                throw new Error(message);
            }

            if (gameId) setOnboardingProgress(gameId, { hasSetFirstBudget: true });

            if (body.gameState && playerId) {
                updateGameState(body.gameState, playerId, gameId);
                pendingBudgetAck = null;
                justSubmitted = false;
                hasUserModified = false;
            } else {
                justSubmitted = true;
                pendingBudgetAck = JSON.parse(JSON.stringify(budget)) as WeeklyBudget;
            }
            showSavedBriefly();
        } catch (error) {
            logger.error('Error saving budget:', error);
            const message = error instanceof Error ? error.message : 'Failed to update budget. Please try again.';
            alert(message);
        } finally {
            isSaving = false;
            if (saveAgainAfterCurrent) {
                saveAgainAfterCurrent = false;
                void flushBudgetSave();
            }
        }
    }

    $effect(() => {
        if (!pendingBudgetAck || !company) return;
        const wb = {
            ...company.weeklyBudget,
            aiPayrollPercent: company.weeklyBudget.aiPayrollPercent ?? 0
        };
        if (weeklyBudgetEquals(wb, pendingBudgetAck)) {
            pendingBudgetAck = null;
            justSubmitted = false;
            hasUserModified = false;
        }
    });

    function normalizePercentages() {
        if (allocatedPercent <= 100) return;
        budget = normalizeBudgetPercentages(budget);
    }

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

    // Loan slider limits (for Request Loan and Repay Loan)
    let maxLoanRequest = $derived(company ? Math.max(0, (company.creditLine ?? 0) - (company.creditUsed ?? 0)) : 0);
    let stepLoanRequest = $derived(Math.max(1, maxLoanRequest / 1000));
    let maxLoanRepay = $derived(
        company ? Math.min(company.totalDebt, Math.max(0, company.cash)) : 0
    );
    let stepLoanRepay = $derived(Math.max(1, maxLoanRepay / 1000));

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
        clearBudgetSaveDebounce();
        clearSavedIndicatorTimer();
        if (!hasUserModified || !gameId || !playerId || company?.status !== 'active') return;
        if (isSaving) return;
        void flushBudgetSave();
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
            {budget}
            {maxLoanRequest}
            {stepLoanRequest}
            {maxLoanRepay}
            {stepLoanRepay}
            {company}
            {macro}
            {formatCurrency}
            onBudgetChange={() => onBudgetChange()}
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
        </div>
    </div>
{/if}
{#if !company || !macro}
    <div class="game-panel p-4">
        <div class="text-center text-gray-400">Loading budget data...</div>
    </div>
{/if}
