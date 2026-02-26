<script lang="ts">
    import { currentCompany, macroState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { calculateLoanCost } from '$lib/game/market/loans';
    import { page } from '$app/stores';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type { WeeklyBudget } from '$lib/game/types';
    import { logger } from 'multiplayer-framework/shared';
    import { formatCurrency as formatCurrencyUtil } from '$lib/utils/currencyFormatting';
    import CurrencyAmount from '$lib/components/CurrencyAmount.svelte';
    import DiscretionarySpendingSection from './DiscretionarySpendingSection.svelte';
    import BudgetSlider from './BudgetSlider.svelte';
import { getEffectiveHumanSalary } from '$lib/game/company/formulas';
import { WEEKS_PER_YEAR, getMaxHumanEmployeesPerCompany } from '$lib/game/constants/gameConstants';
    import { formatEmployeeCount } from '$lib/game/utils/companyUtils';

    let company = $derived($currentCompany);
    let macro = $derived($macroState);
    let mode = $derived($currencyMode);
    let gameId = $derived($page.params.gameId);
    let playerId = $derived(typeof window !== 'undefined' && gameId
        ? loadGameCreator(gameId)?.playerId || null
        : null);

    // Budget state
    let budget = $state<WeeklyBudget>({
        rdPercent: 0,
        marketingPercent: 0,
        lobbyingPercent: 0,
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

    let isSubmitting = $state(false);
    let showSuccess = $state(false);
    let hasUserModified = $state(false);
    let lastCompanyId = $state<string | null>(null);
    /** After submit we skip syncing from company until server has had time to push the update (avoids slider flicker). */
    let justSubmitted = $state(false);

    // Initialize budget from company - only when company ID changes or on first load
    // This prevents WebSocket updates from resetting user's in-progress changes
    $effect(() => {
        if (company) {
            const currentCompanyId = company.id;
            // Only reset budget if:
            // 1. This is the first time we see a company (lastCompanyId is null)
            // 2. The company ID changed (different company)
            // 3. User hasn't modified the budget yet (hasUserModified is false)
            // 4. We didn't just submit (justSubmitted prevents overwriting with stale company.weeklyBudget)
            if (lastCompanyId === null || lastCompanyId !== currentCompanyId || (!hasUserModified && !justSubmitted)) {
                const wb = company.weeklyBudget;
                budget = {
                    ...wb,
                    aiPayrollPercent: wb.aiPayrollPercent ?? 0
                };
                lastCompanyId = currentCompanyId;
                hasUserModified = false;
            }
        }
    });

    let discretionaryBudget = $derived(company
        ? (company.weeklyBudgetRemaining !== undefined 
            ? company.weeklyBudgetRemaining 
            : CorporateCalculator.calculateDiscretionaryBudget(company))
        : 0);

    // Sum of the five allocation buckets only; reserve is derived as leftover
    let allocatedPercent = $derived(budget.rdPercent + budget.marketingPercent + budget.lobbyingPercent +
        budget.engineeringPercent + budget.manufacturingPercent);

    let reservePercent = $derived(Math.max(0, 100 - allocatedPercent));

    function onBudgetChange() {
        hasUserModified = true;
        showSuccess = false;
        justSubmitted = false;
    }

    function normalizePercentages() {
        if (allocatedPercent > 100) {
            const scale = 100 / allocatedPercent;
            budget.rdPercent *= scale;
            budget.marketingPercent *= scale;
            budget.lobbyingPercent *= scale;
            budget.engineeringPercent *= scale;
            budget.manufacturingPercent *= scale;
        }
    }

    // Reactive currency formatter - updates when mode changes
    let formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));

    // Loan slider limits (for Request Loan and Repay Loan)
    let maxLoanRequest = $derived(company ? Math.max(0, (company.creditLine ?? 0) - (company.creditUsed ?? 0)) : 0);
    let stepLoanRequest = $derived(Math.max(1, maxLoanRequest / 1000));
    let maxLoanRepay = $derived(
        company ? Math.min(company.totalDebt, Math.max(0, company.cash)) : 0
    );
    let stepLoanRepay = $derived(Math.max(1, maxLoanRepay / 1000));

    // Calculate projected workforce based on AI payroll percentage (human count capped at 1% of population)
    // Use smoothed discretionary so projection does not jump with weekly remaining or daily revenue
    let projectedWorkforce = $derived.by(() => {
        if (!company || !macro) return { humanCount: 0, cappedHumanCount: 0, aiCount: 0, totalPayroll: 0, humanPayroll: 0, aiPayroll: 0 };

        const smoothedDiscretionary = CorporateCalculator.calculateSmoothedWeeklyDiscretionary(company);
        const payrollCategories = budget.engineeringPercent + budget.manufacturingPercent;
        const totalPayrollBudget = smoothedDiscretionary * (payrollCategories / 100);
        
        // Split based on AI payroll percentage
        const humanPayroll = totalPayrollBudget * (1 - budget.aiPayrollPercent / 100);
        const aiPayroll = totalPayrollBudget * (budget.aiPayrollPercent / 100);
        
        // Calculate headcount (effective salary includes inflation and scarcity)
        const effectiveAnnualSalary = getEffectiveHumanSalary(company, macro);
        const weeklySalary = effectiveAnnualSalary / WEEKS_PER_YEAR;

        const humanCount = humanPayroll > 0 ? Math.floor(humanPayroll / weeklySalary) : 0;
        const maxHumanForCompany = getMaxHumanEmployeesPerCompany(macro.globalPopulation);
        const cappedHumanCount = Math.min(humanCount, maxHumanForCompany);
        
        // For AI, use effective cost per human-equivalent (effectiveAICost is monthly)
        const effectiveAICost = CorporateCalculator.calculateEffectiveAICostPerHumanEquivalent(company, macro);
        const weeklyAICost = effectiveAICost * 12 / 52; // Monthly to weekly (same ratio as human salary)
        const aiCount = aiPayroll > 0 ? Math.floor(aiPayroll / weeklyAICost) : 0;
        
        return {
            humanCount,
            cappedHumanCount,
            aiCount,
            totalPayroll: totalPayrollBudget,
            humanPayroll,
            aiPayroll
        };
    });

    async function submitBudget() {
        if (!company || !gameId || !playerId) return;

        isSubmitting = true;
        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'budget_update',
                    playerId: playerId,
                    data: budget
                })
            });

            if (!response.ok) {
                const jsonPromise = response.json();
                const body = await jsonPromise.catch(() => ({})) as { error?: string; code?: string };
                const message = body?.error ?? `Request failed (${response.status})`;
                throw new Error(message);
            }

            // Keep showing our submitted values until server pushes update (avoids slider flicker)
            justSubmitted = true;
            showSuccess = true;
            // Allow effect to sync from company again after server has had time to push (don't clear showSuccess here)
            setTimeout(() => {
                justSubmitted = false;
                hasUserModified = false;
            }, 5000);
        } catch (error) {
            logger.error('Error submitting budget:', error);
            const message = error instanceof Error ? error.message : 'Failed to update budget. Please try again.';
            alert(message);
        } finally {
            isSubmitting = false;
        }
    }
</script>

{#if company && macro}
    <div class="flex flex-col">
        <div class="space-y-6 pb-24">
            <h2 class="text-2xl font-bold">Weekly Budget Allocation</h2>

            <DiscretionarySpendingSection
            {budget}
            {discretionaryBudget}
            allocatedPercent={allocatedPercent}
            reservePercent={reservePercent}
            {formatCurrency}
            {normalizePercentages}
            industry={company.industry}
            onBudgetChange={() => onBudgetChange()}
        />

        <!-- AI to Human Workforce Allocation -->
        <div class="game-panel p-6">
            <h3 class="text-xl font-semibold mb-4">AI to Human Workforce Allocation</h3>
            <div class="mb-4">
                <div class="text-sm text-gray-400 mb-2">
                    This setting determines what percentage of payroll goes to AI vs human employees across all budget categories (Engineering, Manufacturing, etc.).
                </div>
                <div class="text-xs text-gray-500 mb-4">
                    At 0%, all employees are human. At 100%, all employees are AI. The system will automatically adjust your workforce based on this allocation.
                </div>
            </div>

            <BudgetSlider
                id="ai-payroll-percent"
                label="AI Payroll Percentage"
                value={budget.aiPayrollPercent}
                amount={formatCurrency(projectedWorkforce.aiPayroll)}
                onChange={(newValue) => {
                    budget.aiPayrollPercent = newValue;
                    onBudgetChange();
                }}
            />

            <div class="mt-4 pt-4 border-t border-gray-700">
                <h4 class="text-sm font-medium mb-2">Projected Workforce</h4>
                <div class="grid grid-cols-2 gap-4 text-sm">
                    <div>
                        <div class="text-gray-400">Human Employees</div>
                        <div class="text-lg font-semibold">{formatEmployeeCount(projectedWorkforce.cappedHumanCount)}</div>
                        {#if projectedWorkforce.humanCount > projectedWorkforce.cappedHumanCount}
                            <div class="text-xs text-amber-400">Requested: {formatEmployeeCount(projectedWorkforce.humanCount)} (max 1% of population)</div>
                        {/if}
                        <div class="text-xs text-gray-500">Current: {formatEmployeeCount(company.humanEmployees)}</div>
                        <div class="text-xs text-gray-500">Payroll: <CurrencyAmount value={formatCurrency(projectedWorkforce.humanPayroll)} />/week</div>
                    </div>
                    <div>
                        <div class="text-gray-400">AI Employees (human-equivalent)</div>
                        <div class="text-lg font-semibold">{formatEmployeeCount(projectedWorkforce.aiCount)}</div>
                        <div class="text-xs text-gray-500">Current: {formatEmployeeCount(Math.floor(
                            CorporateCalculator.calculateAIEquivalent(company.aiEmployees)
                        ))}</div>
                        <div class="text-xs text-gray-500">Payroll: <CurrencyAmount value={formatCurrency(projectedWorkforce.aiPayroll)} />/week</div>
                    </div>
                </div>
                {#if (new Date().getFullYear() + macro.yearsElapsed) < 2027}
                    <div class="mt-3 text-xs text-yellow-400 bg-yellow-900/20 p-2 rounded">
                        ⚠️ Early Game: AI is less effective in {new Date().getFullYear() + macro.yearsElapsed}. 
                        Productivity multiplier: {CorporateCalculator.calculateAIProductivityMultiplier(company, macro).toFixed(2)}x
                    </div>
                {/if}
            </div>
        </div>

        <!-- Loan Management -->
        <div class="game-panel p-6">
            <h3 class="text-xl font-semibold mb-4">Loan Management</h3>
            <div class="grid grid-cols-2 gap-4">
                <div>
                    <div class="flex justify-between mb-2">
                        <label for="loan-request-input" class="text-sm text-gray-400">Request Loan</label>
                        <span class="text-sm font-medium tabular-nums">{formatCurrency(budget.loanRequest)}</span>
                    </div>
                    <input
                        id="loan-request-input"
                        type="range"
                        min="0"
                        max={maxLoanRequest}
                        step={stepLoanRequest}
                        value={Math.min(budget.loanRequest, maxLoanRequest)}
                        oninput={(e) => {
                            const v = parseFloat((e.target as HTMLInputElement).value);
                            budget.loanRequest = Math.min(v, maxLoanRequest);
                            onBudgetChange();
                        }}
                        class="w-full cursor-pointer"
                    />
                    <div class="text-xs text-gray-500 mt-1">
                        Available Credit: <CurrencyAmount value={formatCurrency(maxLoanRequest)} />
                    </div>
                </div>
                <div>
                    <div class="flex justify-between mb-2">
                        <label for="loan-repayment-input" class="text-sm text-gray-400">Repay Loan</label>
                        <span class="text-sm font-medium tabular-nums">{formatCurrency(budget.loanRepayment)}</span>
                    </div>
                    <input
                        id="loan-repayment-input"
                        type="range"
                        min="0"
                        max={maxLoanRepay}
                        step={stepLoanRepay}
                        value={Math.min(budget.loanRepayment, maxLoanRepay)}
                        oninput={(e) => {
                            const v = parseFloat((e.target as HTMLInputElement).value);
                            budget.loanRepayment = Math.min(v, maxLoanRepay);
                            onBudgetChange();
                        }}
                        class="w-full cursor-pointer"
                    />
                    <div class="text-xs text-gray-500 mt-1">
                        Current Debt: <CurrencyAmount value={formatCurrency(company.totalDebt)} />
                    </div>
                </div>
            </div>
        </div>
        </div>

        <!-- Sticky Submit Bar: extends to viewport bottom, opaque so content does not show through -->
        <div class="sticky bottom-0 z-10 -mx-6 mt-6 flex flex-col gap-3 border-t border-gray-700 bg-gray-900 px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.3)] [background-color:#111827]">
            {#if company.status !== 'active'}
                <div class="rounded bg-amber-900/30 border border-amber-700/50 text-amber-200 px-4 py-3 text-sm">
                    Your company is no longer active (e.g. bankrupt). Budget cannot be updated.
                </div>
            {/if}
            <div class="flex justify-end">
                <button
                    onclick={submitBudget}
                    disabled={isSubmitting || allocatedPercent > 100 || company.status !== 'active'}
                    class="flex items-center gap-2 px-6 py-2 rounded font-medium transition-colors
                        {showSuccess
                            ? 'bg-green-600 text-white cursor-default'
                            : 'bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed'}"
                    aria-live="polite"
                    aria-label={showSuccess ? 'Budget saved' : isSubmitting ? 'Submitting' : 'Submit budget'}
                >
                    {#if showSuccess}
                        <svg class="shrink-0 size-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                        </svg>
                        Saved
                    {:else if isSubmitting}
                        Submitting...
                    {:else}
                        Submit Budget
                    {/if}
                </button>
            </div>
        </div>
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading budget data...</div>
    </div>
{/if}
