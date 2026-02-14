<script lang="ts">
    import { currentCompany, macroState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { AI_TIERS, getAIAnnualCost } from '$lib/game/constants';
    import { formatCurrency as formatCurrencyUtil } from '$lib/utils/currencyFormatting';
    import MetricTooltip from '$lib/components/MetricTooltip.svelte';
    import CurrencyAmount from '$lib/components/CurrencyAmount.svelte';
    import { formatEmployeeCount } from '$lib/game/utils/companyUtils';

    let company = $derived($currentCompany);
    let macro = $derived($macroState);
    let mode = $derived($currencyMode);
    let gameYear = $derived(macro ? new Date().getFullYear() + macro.yearsElapsed : new Date().getFullYear());

    // Reactive currency formatter - updates when mode changes
    let formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));
</script>

{#if company && macro}
    <div class="space-y-6">
        <h2 class="text-2xl font-bold">Workforce</h2>

        <!-- Human Workforce -->
        <div class="game-panel p-6">
            <h3 class="text-xl font-semibold mb-4">Human Employees</h3>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Total Count
                        <MetricTooltip text="Total number of human employees working for the company. Human employees require salaries and have morale levels that affect productivity." />
                    </div>
                    <div class="text-lg font-semibold">{formatEmployeeCount(company.humanEmployees)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Average Salary
                        <MetricTooltip text="The average annual salary paid to human employees. Higher salaries can improve morale and productivity but increase costs." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(company.humanWorkforce.averageSalary)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Morale
                        <MetricTooltip text="Employee morale on a scale of 0-100. Higher morale improves productivity and reduces attrition. Morale is affected by salaries, working conditions, and company performance." />
                    </div>
                    <div class="text-lg font-semibold">{company.humanWorkforce.morale.toFixed(1)}/100</div>
                    <div class="w-full bg-gray-700 rounded-full h-2 mt-2">
                        <div
                            class="bg-green-500 h-2 rounded-full"
                            style="width: {company.humanWorkforce.morale}%"
                        ></div>
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Productivity
                        <MetricTooltip text="The productivity level of human employees as a percentage. Higher productivity means employees generate more value per hour worked. Affected by morale and working conditions." />
                    </div>
                    <div class="text-lg font-semibold">{(company.humanWorkforce.productivity * 100).toFixed(0)}%</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Daily Payroll
                        <MetricTooltip text="Total daily cost of human employee salaries. This is calculated from the number of employees and their average salary." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(company.dailyCosts.payroll)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Weekly Payroll
                        <MetricTooltip text="Total weekly cost of human employee salaries. Calculated as daily payroll multiplied by 7." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(company.dailyCosts.payroll * 7)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Annual Payroll
                        <MetricTooltip text="Total annual cost of human employee salaries. Calculated as daily payroll multiplied by 365." />
                    </div>
                    <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(company.dailyCosts.payroll * 365)} /></div>
                </div>
                <div>
                    <div class="text-sm text-gray-400 flex items-center">
                        Attrition Rate
                        <MetricTooltip text="The annual percentage of employees who leave the company. Higher attrition increases hiring costs and can disrupt operations. Affected by morale and company performance." />
                    </div>
                    <div class="text-lg font-semibold">{(company.humanWorkforce.attritionRate * 100).toFixed(2)}%</div>
                </div>
            </div>
        </div>

        <!-- AI Workforce -->
        <div class="game-panel p-6">
            <h3 class="text-xl font-semibold mb-4">AI Employees</h3>
            <div class="space-y-4">
                {#each [
                    { tierKey: 'assistant', label: 'AI Assistants', count: company.aiEmployees.assistants, available: 2024 },
                    { tierKey: 'worker', label: 'AI Workers', count: company.aiEmployees.workers, available: 2027 },
                    { tierKey: 'manager', label: 'AI Managers', count: company.aiEmployees.managers, available: 2035 },
                    { tierKey: 'executive', label: 'AI Executives', count: company.aiEmployees.executives, available: 2037 }
                ] as tier}
                    {@const config = AI_TIERS[tier.tierKey as keyof typeof AI_TIERS]}
                    {@const annualCost = getAIAnnualCost(tier.tierKey as any, gameYear)}
                    {@const isAvailable = gameYear >= (config?.availableFrom || tier.available)}
                    <div class="border border-gray-700 rounded p-4 {isAvailable ? '' : 'opacity-50'}">
                        <div class="flex justify-between items-center mb-2">
                            <div>
                                <div class="font-semibold">{tier.label}</div>
                                <div class="text-sm text-gray-400">
                                    {isAvailable ? 'Available' : `Available from ${tier.available}`}
                                </div>
                            </div>
                            <div class="text-right">
                                <div class="text-lg font-semibold">{formatEmployeeCount(tier.count)}</div>
                                {#if isAvailable}
                                    <div class="text-sm text-gray-400"><CurrencyAmount value={formatCurrency(annualCost)} />/yr</div>
                                {/if}
                            </div>
                        </div>
                        {#if isAvailable && tier.count > 0}
                            <div class="text-sm text-gray-500">
                                Total: <CurrencyAmount value={formatCurrency(annualCost * tier.count)} />/yr
                            </div>
                        {/if}
                    </div>
                {/each}
            </div>
            <div class="mt-4 pt-4 border-t border-gray-700">
                <div class="text-sm text-gray-400">Total Daily AI Costs</div>
                <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrency(company.dailyCosts.aiServices)} /></div>
            </div>
        </div>
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading workforce data...</div>
    </div>
{/if}
