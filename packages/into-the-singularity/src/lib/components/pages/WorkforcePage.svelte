<script lang="ts">
    import { currentCompany, macroState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { CurrencyDisplay } from '$lib/game/currencyDisplay';
    import { AI_TIERS, getAIMonthlyCost } from '$lib/game/constants';

    $: company = $currentCompany;
    $: macro = $macroState;
    $: mode = $currencyMode;

    $: currencyDisplay = new CurrencyDisplay(mode);
    $: gameYear = macro ? new Date().getFullYear() + macro.yearsElapsed : new Date().getFullYear();

    // Reactive currency formatter - updates when mode changes
    $: formatCurrency = (amount: number | null | undefined): string => {
        if (amount == null || isNaN(amount)) {
            return '$0.00';
        }
        if (!macro) return `$${amount.toFixed(2)}`;
        const btcPrice = currencyDisplay.getBtcPrice(macro);
        return currencyDisplay.format(amount, btcPrice);
    };
</script>

{#if company && macro}
    <div class="space-y-6">
        <h2 class="text-2xl font-bold">Workforce</h2>

        <!-- Human Workforce -->
        <div class="game-panel p-6">
            <h3 class="text-xl font-semibold mb-4">Human Employees</h3>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                    <div class="text-sm text-gray-400">Total Count</div>
                    <div class="text-lg font-semibold">{company.humanEmployees}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Average Salary</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.humanWorkforce.averageSalary)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Morale</div>
                    <div class="text-lg font-semibold">{company.humanWorkforce.morale.toFixed(1)}/100</div>
                    <div class="w-full bg-gray-700 rounded-full h-2 mt-2">
                        <div
                            class="bg-green-500 h-2 rounded-full"
                            style="width: {company.humanWorkforce.morale}%"
                        ></div>
                    </div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Productivity</div>
                    <div class="text-lg font-semibold">{(company.humanWorkforce.productivity * 100).toFixed(0)}%</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Daily Payroll</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.dailyCosts.payroll)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Weekly Payroll</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.dailyCosts.payroll * 7)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Annual Payroll</div>
                    <div class="text-lg font-semibold">{formatCurrency(company.dailyCosts.payroll * 365)}</div>
                </div>
                <div>
                    <div class="text-sm text-gray-400">Attrition Rate</div>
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
                    {@const monthlyCost = getAIMonthlyCost(tier.tierKey as any, gameYear)}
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
                                <div class="text-lg font-semibold">{tier.count}</div>
                                {#if isAvailable}
                                    <div class="text-sm text-gray-400">{formatCurrency(monthlyCost)}/mo</div>
                                {/if}
                            </div>
                        </div>
                        {#if isAvailable && tier.count > 0}
                            <div class="text-sm text-gray-500">
                                Total: {formatCurrency(monthlyCost * tier.count)}/mo
                            </div>
                        {/if}
                    </div>
                {/each}
            </div>
            <div class="mt-4 pt-4 border-t border-gray-700">
                <div class="text-sm text-gray-400">Total Daily AI Costs</div>
                <div class="text-lg font-semibold">{formatCurrency(company.dailyCosts.aiServices)}</div>
            </div>
        </div>
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading workforce data...</div>
    </div>
{/if}
