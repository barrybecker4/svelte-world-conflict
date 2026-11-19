<script lang="ts">
    import { currentCompany, macroState, gameState } from '#lib/stores/gameState.js';
    import { currencyMode } from '#lib/stores/currencyDisplay.js';
    import { toNumeraireForDisplayCost } from '#lib/game/utils/currencyDisplay.js';
    import { AI_WORKFORCE_TIERS, getAIAnnualCost } from '#lib/game/constants/index.js';
    import { formatCurrency as formatCurrencyUtil } from '#lib/utils/currencyFormatting.js';
    import { MetricTooltip, CurrencyAmount } from 'shared-ui';
    import { formatEmployeeCount } from '#lib/game/utils/companyUtils.js';

    let company = $derived($currentCompany);
    let macro = $derived($macroState);
    let mode = $derived($currencyMode);
    /** Simulation calendar year (matches server getCurrentGameYear), not wall-clock + yearsElapsed. */
    let gameYear = $derived.by(() => {
        const state = $gameState;
        if (state?.currentDate) {
            const d = state.currentDate instanceof Date ? state.currentDate : new Date(state.currentDate);
            if (!isNaN(d.getTime())) return d.getFullYear();
        }
        return new Date().getFullYear();
    });

    // Reactive currency formatter - updates when mode changes
    let formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));
    // AI costs from getAIAnnualCost are in dollars; convert to numeraire for display when bitcoin standard
    let costInNumeraire = $derived((dollars: number) => toNumeraireForDisplayCost(dollars, macro));
    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const currencyScaleMode = $derived(isBitcoinStandard ? ('compact' as const) : ('usdFiat' as const));
</script>

{#if company && macro}
    <div class="space-y-4">
        <h2 class="text-xl font-bold">Workforce</h2>

        <!-- Human Workforce -->
        <div class="game-panel p-4">
            <h3 class="mb-2 text-lg font-semibold">Human Employees</h3>
            <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
                <div>
                    <div class="flex items-center text-xs text-gray-400">
                        Total Count
                        <MetricTooltip
                            text="Total number of human employees working for the company. Human employees require salaries and benefits."
                        />
                    </div>
                    <div class="text-base font-semibold">{formatEmployeeCount(company.humanEmployees)}</div>
                </div>
                <div>
                    <div class="flex items-center text-xs text-gray-400">
                        Average Salary
                        <MetricTooltip
                            text="The average annual salary paid to human employees. Higher salaries increase costs."
                        />
                    </div>
                    <div class="text-base font-semibold">
                        <CurrencyAmount
                            value={formatCurrency(company.humanWorkforce.averageSalary)}
                            scaleAmount={company.humanWorkforce.averageSalary}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    </div>
                </div>
                <div>
                    <div class="flex items-center text-xs text-gray-400">
                        Daily Payroll
                        <MetricTooltip
                            text="Total daily cost of human employee salaries. This is calculated from the number of employees and their average salary."
                        />
                    </div>
                    <div class="text-base font-semibold">
                        <CurrencyAmount
                            value={formatCurrency(company.dailyCosts.payroll)}
                            scaleAmount={company.dailyCosts.payroll}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    </div>
                </div>
                <div>
                    <div class="flex items-center text-xs text-gray-400">
                        Annual Payroll
                        <MetricTooltip
                            text="Total annual cost of human employee salaries. Calculated as daily payroll multiplied by 365."
                        />
                    </div>
                    <div class="text-base font-semibold">
                        <CurrencyAmount
                            value={formatCurrency(company.dailyCosts.payroll * 365)}
                            scaleAmount={company.dailyCosts.payroll * 365}
                            scaleTooltipMode={currencyScaleMode}
                        />
                    </div>
                </div>
            </div>
        </div>

        <!-- AI Workforce -->
        <div class="game-panel p-4">
            <h3 class="mb-2 text-lg font-semibold">AI Employees</h3>
            <div class="space-y-3">
                {#each AI_WORKFORCE_TIERS as tier}
                    {@const annualCost = getAIAnnualCost(tier.tierKey, gameYear)}
                    {@const count = company.aiEmployees[tier.employeeKey]}
                    {@const isAvailable = gameYear >= tier.availableFrom}
                    <div class="rounded border border-gray-700 p-3 {isAvailable ? '' : 'opacity-50'}">
                        <div class="mb-1 flex items-center justify-between">
                            <div>
                                <div class="text-sm font-semibold">{tier.label}</div>
                                <div class="text-xs text-gray-400">
                                    {isAvailable ? 'Available' : `Available from ${tier.availableFrom}`}
                                </div>
                            </div>
                            <div class="text-right">
                                <div class="text-base font-semibold">{formatEmployeeCount(count)}</div>
                                {#if isAvailable}
                                    <div class="text-xs text-gray-400">
                                        <CurrencyAmount
                                            value={formatCurrency(costInNumeraire(annualCost))}
                                            scaleAmount={costInNumeraire(annualCost)}
                                            scaleTooltipMode={currencyScaleMode}
                                        />/yr
                                    </div>
                                {/if}
                            </div>
                        </div>
                        {#if isAvailable && count > 0}
                            <div class="text-xs text-gray-500">
                                Total: <CurrencyAmount
                                    value={formatCurrency(costInNumeraire(annualCost * count))}
                                    scaleAmount={costInNumeraire(annualCost * count)}
                                    scaleTooltipMode={currencyScaleMode}
                                />/yr
                            </div>
                        {/if}
                    </div>
                {/each}
            </div>
            <div class="mt-3 border-t border-gray-700 pt-3">
                <div class="text-xs text-gray-400">Total Daily AI Costs</div>
                <div class="text-base font-semibold">
                    <CurrencyAmount
                        value={formatCurrency(company.dailyCosts.aiServices)}
                        scaleAmount={company.dailyCosts.aiServices}
                        scaleTooltipMode={currencyScaleMode}
                    />
                </div>
            </div>
        </div>
    </div>
{:else}
    <div class="game-panel p-4">
        <div class="text-center text-gray-400">Loading workforce data...</div>
    </div>
{/if}
