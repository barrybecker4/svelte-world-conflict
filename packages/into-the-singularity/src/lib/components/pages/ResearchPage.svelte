<script lang="ts">
    import { currentCompany, macroState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { CurrencyDisplay } from '$lib/game/currencyDisplay';
    import TechTreeVisualization from '../TechTreeVisualization.svelte';

    $: company = $currentCompany;
    $: macro = $macroState;
    $: mode = $currencyMode;

    $: currencyDisplay = new CurrencyDisplay(mode);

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
    <div class="flex flex-col h-full">
        <div class="flex-shrink-0 mb-6">
            <h2 class="text-2xl font-bold mb-6">Research & Development</h2>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                <div class="game-panel p-6">
                    <h3 class="text-xl font-semibold mb-4">R&D Status</h3>
                    <div class="grid grid-cols-2 gap-4">
                        <div>
                            <div class="text-sm text-gray-400">Cumulative R&D Spend</div>
                            <div class="text-lg font-semibold">{formatCurrency(company.techState.cumulativeRDSpend)}</div>
                        </div>
                        <div>
                            <div class="text-sm text-gray-400">R&D Efficiency</div>
                            <div class="text-lg font-semibold">{(company.techState.rdEfficiency * 100).toFixed(0)}%</div>
                        </div>
                        <div>
                            <div class="text-sm text-gray-400">Current Focus</div>
                            <div class="text-lg font-semibold">{company.techState.rdFocus || 'None'}</div>
                        </div>
                        <div>
                            <div class="text-sm text-gray-400">Unlocked Milestones</div>
                            <div class="text-lg font-semibold">{company.techState.unlockedMilestones.length}</div>
                        </div>
                    </div>
                </div>

                <div class="game-panel p-6">
                    <h3 class="text-xl font-semibold mb-4">Global Tech Progress</h3>
                    <div class="text-gray-400">
                        <div>Global Milestones Achieved: {macro.achievedMilestones.length}</div>
                        <div class="mt-2 text-sm">
                            {#if macro.achievedMilestones.length > 0}
                                Recent: {macro.achievedMilestones.slice(-3).join(', ')}
                            {:else}
                                No milestones achieved yet
                            {/if}
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="game-panel p-6 flex-1 flex flex-col min-h-0">
            <h3 class="text-xl font-semibold mb-4 flex-shrink-0">Tech Tree</h3>
            <div class="flex-1 min-h-0">
                {#if company && macro}
                    <TechTreeVisualization {company} {macro} />
                {/if}
            </div>
        </div>
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading research data...</div>
    </div>
{/if}
