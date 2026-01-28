<script lang="ts">
    import type { WeeklyBudget } from '$lib/game/types';
    import BudgetSlider from './BudgetSlider.svelte';
    import CurrencyAmount from '$lib/components/CurrencyAmount.svelte';

    interface Props {
        budget: WeeklyBudget;
        discretionaryBudget: number;
        totalPercent: number;
        formatCurrency: (amount: number | null | undefined) => string;
        normalizePercentages: () => void;
        onBudgetChange?: () => void;
    }

    let { budget, discretionaryBudget, totalPercent, formatCurrency, normalizePercentages, onBudgetChange }: Props = $props();

    const rdAmount = $derived(discretionaryBudget * (budget.rdPercent / 100));
    const marketingAmount = $derived(discretionaryBudget * (budget.marketingPercent / 100));
    const lobbyingAmount = $derived(discretionaryBudget * (budget.lobbyingPercent / 100));
    const maAmount = $derived(discretionaryBudget * (budget.maWarChestPercent / 100));
    const engineeringAmount = $derived(discretionaryBudget * (budget.engineeringPercent / 100));
    const manufacturingAmount = $derived(discretionaryBudget * (budget.manufacturingPercent / 100));
    const reserveAmount = $derived(discretionaryBudget * (budget.reservePercent / 100));

    function calculateTotal(): number {
        return budget.rdPercent + budget.marketingPercent + budget.lobbyingPercent + 
               budget.maWarChestPercent + budget.engineeringPercent + budget.manufacturingPercent + 
               budget.reservePercent;
    }

    function handleRdChange(newValue: number) {
        budget.rdPercent = newValue;
        onBudgetChange?.();
        if (calculateTotal() > 100) {
            normalizePercentages();
        }
    }

    function handleMarketingChange(newValue: number) {
        budget.marketingPercent = newValue;
        onBudgetChange?.();
        if (calculateTotal() > 100) {
            normalizePercentages();
        }
    }

    function handleLobbyingChange(newValue: number) {
        budget.lobbyingPercent = newValue;
        onBudgetChange?.();
        if (calculateTotal() > 100) {
            normalizePercentages();
        }
    }

    function handleMaWarChestChange(newValue: number) {
        budget.maWarChestPercent = newValue;
        onBudgetChange?.();
        if (calculateTotal() > 100) {
            normalizePercentages();
        }
    }

    function handleEngineeringChange(newValue: number) {
        budget.engineeringPercent = newValue;
        onBudgetChange?.();
        if (calculateTotal() > 100) {
            normalizePercentages();
        }
    }

    function handleManufacturingChange(newValue: number) {
        budget.manufacturingPercent = newValue;
        onBudgetChange?.();
        if (calculateTotal() > 100) {
            normalizePercentages();
        }
    }

    function handleReserveChange(newValue: number) {
        budget.reservePercent = newValue;
        onBudgetChange?.();
        if (calculateTotal() > 100) {
            normalizePercentages();
        }
    }
</script>

<div class="game-panel p-6">
    <h3 class="text-xl font-semibold mb-4">Discretionary Spending</h3>
    <div class="mb-4">
        <div class="text-sm text-gray-400 mb-2">
            Available Discretionary Budget: <CurrencyAmount value={formatCurrency(discretionaryBudget)} />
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
            onChange={handleRdChange}
        />
        <BudgetSlider
            id="marketing-percent"
            label="Marketing"
            value={budget.marketingPercent}
            amount={formatCurrency(marketingAmount)}
            onChange={handleMarketingChange}
        />
        <BudgetSlider
            id="lobbying-percent"
            label="Lobbying"
            value={budget.lobbyingPercent}
            amount={formatCurrency(lobbyingAmount)}
            onChange={handleLobbyingChange}
        />
        <BudgetSlider
            id="ma-war-chest-percent"
            label="M&A War Chest"
            value={budget.maWarChestPercent}
            amount={formatCurrency(maAmount)}
            onChange={handleMaWarChestChange}
        />
        <BudgetSlider
            id="engineering-percent"
            label="Engineering"
            value={budget.engineeringPercent}
            amount={formatCurrency(engineeringAmount)}
            onChange={handleEngineeringChange}
        />
        <BudgetSlider
            id="manufacturing-percent"
            label="Manufacturing"
            value={budget.manufacturingPercent}
            amount={formatCurrency(manufacturingAmount)}
            onChange={handleManufacturingChange}
        />
        <BudgetSlider
            id="reserve-percent"
            label="Reserve"
            value={budget.reservePercent}
            amount={formatCurrency(reserveAmount)}
            onChange={handleReserveChange}
        />
    </div>
</div>
