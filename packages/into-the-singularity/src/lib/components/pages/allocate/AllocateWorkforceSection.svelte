<script lang="ts">
    import type { Company, MacroState, WeeklyBudget } from '$lib/game/types';
    import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
    import BudgetSlider from '$lib/components/pages/BudgetSlider.svelte';
    import CurrencyAmount from '$lib/components/CurrencyAmount.svelte';
    import { formatEmployeeCount } from '$lib/game/utils/companyUtils';

    interface ProjectedWorkforce {
        humanCount: number;
        cappedHumanCount: number;
        aiCount: number;
        totalPayroll: number;
        humanPayroll: number;
        aiPayroll: number;
    }

    interface Props {
        budget: WeeklyBudget;
        projectedWorkforce: ProjectedWorkforce;
        company: Company;
        macro: MacroState;
        formatCurrency: (amount: number | null | undefined) => string;
        onBudgetChange: () => void;
    }

    let { budget, projectedWorkforce, company, macro, formatCurrency, onBudgetChange }: Props = $props();

    const currentYear = $derived(new Date().getFullYear());
    const gameYear = $derived(currentYear + macro.yearsElapsed);
    const showEarlyGameWarning = $derived(gameYear < 2027);
    const multiplier = $derived(CorporateCalculator.calculateAIProductivityMultiplier(company, macro));
    const aiEquivalent = $derived(CorporateCalculator.calculateAIEquivalent(company.aiEmployees));
</script>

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
                <div class="text-xs text-gray-500">Current: {formatEmployeeCount(Math.floor(aiEquivalent))}</div>
                <div class="text-xs text-gray-500">Payroll: <CurrencyAmount value={formatCurrency(projectedWorkforce.aiPayroll)} />/week</div>
            </div>
        </div>
        {#if showEarlyGameWarning}
            <div class="mt-3 text-xs text-yellow-400 bg-yellow-900/20 p-2 rounded">
                Early Game: AI is less effective in {gameYear}. Productivity multiplier: {multiplier.toFixed(2)}x
            </div>
        {/if}
    </div>
</div>
