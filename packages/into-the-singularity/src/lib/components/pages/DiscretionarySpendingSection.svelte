<script lang="ts">
    import type { WeeklyBudget } from '$lib/game/types';
    import BudgetSlider from './BudgetSlider.svelte';

    interface Props {
        budget: WeeklyBudget;
        discretionaryBudget: number;
        totalPercent: number;
        formatCurrency: (amount: number | null | undefined) => string;
        normalizePercentages: () => void;
    }

    let { budget, discretionaryBudget, totalPercent, formatCurrency, normalizePercentages }: Props = $props();

    const rdAmount = $derived(discretionaryBudget * (budget.rdPercent / 100));
    const marketingAmount = $derived(discretionaryBudget * (budget.marketingPercent / 100));
    const lobbyingAmount = $derived(discretionaryBudget * (budget.lobbyingPercent / 100));
    const maAmount = $derived(discretionaryBudget * (budget.maWarChestPercent / 100));
    const engineeringAmount = $derived(discretionaryBudget * (budget.engineeringPercent / 100));
    const manufacturingAmount = $derived(discretionaryBudget * (budget.manufacturingPercent / 100));
    const reserveAmount = $derived(discretionaryBudget * (budget.reservePercent / 100));
</script>

<div class="game-panel p-6">
    <h3 class="text-xl font-semibold mb-4">Discretionary Spending</h3>
    <div class="mb-4">
        <div class="text-sm text-gray-400 mb-2">
            Available Discretionary Budget: {formatCurrency(discretionaryBudget)}
        </div>
        <div class="text-sm {totalPercent > 100 ? 'text-red-400' : 'text-gray-400'}">
            Total: {totalPercent.toFixed(1)}% {totalPercent > 100 ? '(exceeds 100%)' : ''}
        </div>
    </div>

    <div class="space-y-4">
        <BudgetSlider
            id="rd-percent"
            label="R&D"
            value={budget.rdPercent}
            amount={formatCurrency(rdAmount)}
            onInput={normalizePercentages}
        />
        <BudgetSlider
            id="marketing-percent"
            label="Marketing"
            value={budget.marketingPercent}
            amount={formatCurrency(marketingAmount)}
            onInput={normalizePercentages}
        />
        <BudgetSlider
            id="lobbying-percent"
            label="Lobbying"
            value={budget.lobbyingPercent}
            amount={formatCurrency(lobbyingAmount)}
            onInput={normalizePercentages}
        />
        <BudgetSlider
            id="ma-war-chest-percent"
            label="M&A War Chest"
            value={budget.maWarChestPercent}
            amount={formatCurrency(maAmount)}
            onInput={normalizePercentages}
        />
        <BudgetSlider
            id="engineering-percent"
            label="Engineering"
            value={budget.engineeringPercent}
            amount={formatCurrency(engineeringAmount)}
            onInput={normalizePercentages}
        />
        <BudgetSlider
            id="manufacturing-percent"
            label="Manufacturing"
            value={budget.manufacturingPercent}
            amount={formatCurrency(manufacturingAmount)}
            onInput={normalizePercentages}
        />
        <BudgetSlider
            id="reserve-percent"
            label="Reserve"
            value={budget.reservePercent}
            amount={formatCurrency(reserveAmount)}
            onInput={normalizePercentages}
        />
    </div>
</div>
