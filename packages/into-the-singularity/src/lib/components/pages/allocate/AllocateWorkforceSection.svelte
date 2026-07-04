<script lang="ts">
    import type { Company, MacroState, WeeklyBudget } from '$lib/game/types';
    import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
    import BudgetSlider from '$lib/components/pages/BudgetSlider.svelte';
    import { CurrencyAmount } from 'shared-ui';
    import { formatEmployeeCount } from '$lib/game/utils/companyUtils';
    import type { ProjectedWorkforce } from '$lib/game/company/budget/workforceAllocationProjection';

    const TOOLTIP_AI_PAYROLL = `Share of payroll spent on AI vs. human employees, applied across all budget categories (Engineering, Manufacturing, etc.).

At 0%, all employees are human. At 100%, all employees are AI. The system automatically adjusts your workforce based on this allocation.`;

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
    const isBitcoinStandard = $derived(macro.monetaryStandard === 'bitcoin');
    const currencyScaleMode = $derived(isBitcoinStandard ? ('compact' as const) : ('usdFiat' as const));
</script>

<div class="game-panel p-4">
    <h3 class="text-lg font-semibold mb-2">AI to human workforce allocation</h3>
    <p class="text-xs text-gray-400 mb-3">
        Share of payroll spent on AI vs. human employees, applied across all budget categories.
    </p>

    <BudgetSlider
        id="ai-payroll-percent"
        label="AI payroll"
        value={budget.aiPayrollPercent}
        amount={formatCurrency(projectedWorkforce.aiPayroll)}
        scaleAmount={projectedWorkforce.aiPayroll}
        scaleTooltipMode={currencyScaleMode}
        tooltip={TOOLTIP_AI_PAYROLL}
        onChange={(newValue) => {
            budget.aiPayrollPercent = newValue;
            onBudgetChange();
        }}
    />

    <div class="mt-4 grid grid-cols-2 gap-4">
        <div>
            <div class="text-xs text-gray-400 mb-1">Human Employees</div>
            <div class="text-2xl font-semibold tabular-nums">
                {formatEmployeeCount(projectedWorkforce.cappedHumanCount)}
            </div>
            <div class="text-xs text-gray-500 mt-1">
                was {formatEmployeeCount(company.humanEmployees)} ·
                <CurrencyAmount
                    value={formatCurrency(projectedWorkforce.humanPayroll)}
                    scaleAmount={projectedWorkforce.humanPayroll}
                    scaleTooltipMode={currencyScaleMode}
                />/wk payroll
            </div>
            {#if projectedWorkforce.humanCount > projectedWorkforce.cappedHumanCount}
                <div class="text-xs text-amber-400 mt-1">
                    Requested {formatEmployeeCount(projectedWorkforce.humanCount)} (max 1% of population)
                </div>
            {/if}
            {#if showEarlyGameWarning}
                <span class="inline-block mt-2 rounded bg-yellow-900/30 px-2 py-0.5 text-xs text-yellow-400">
                    {gameYear}: AI productivity x{multiplier.toFixed(2)}
                </span>
            {/if}
        </div>
        <div>
            <div class="text-xs text-gray-400 mb-1">AI Employees</div>
            <div class="text-2xl font-semibold tabular-nums">
                {formatEmployeeCount(projectedWorkforce.aiCount)}
            </div>
            <div class="text-xs text-gray-500 mt-1">
                was {formatEmployeeCount(Math.floor(aiEquivalent))} ·
                <CurrencyAmount
                    value={formatCurrency(projectedWorkforce.aiPayroll)}
                    scaleAmount={projectedWorkforce.aiPayroll}
                    scaleTooltipMode={currencyScaleMode}
                />/wk payroll
            </div>
        </div>
    </div>
</div>
