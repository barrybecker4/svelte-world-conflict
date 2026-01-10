<script lang="ts">
    import { currentCompany, macroState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { CurrencyDisplay } from '$lib/game/currencyDisplay';
    import { CorporateCalculator } from '$lib/game/CorporateCalculator';
    import { calculateLoanCost } from '$lib/game/loans';
    import { page } from '$app/stores';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type { WeeklyBudget } from '$lib/game/types';
    import { logger } from 'multiplayer-framework/shared';

    $: company = $currentCompany;
    $: macro = $macroState;
    $: mode = $currencyMode;

    $: currencyDisplay = new CurrencyDisplay(mode);
    $: gameId = $page.params.gameId;
    $: playerId = typeof window !== 'undefined' && gameId
        ? loadGameCreator(gameId)?.playerId || null
        : null;

    // Budget state
    let budget: WeeklyBudget = {
        rdPercent: 0,
        marketingPercent: 0,
        lobbyingPercent: 0,
        maWarChestPercent: 0,
        engineeringPercent: 0,
        manufacturingPercent: 0,
        reservePercent: 0,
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
    };

    let isSubmitting = false;
    let showSuccess = false;

    // Initialize budget from company
    $: if (company) {
        budget = { ...company.weeklyBudget };
    }

    $: discretionaryBudget = company
        ? (company.weeklyBudgetRemaining !== undefined 
            ? company.weeklyBudgetRemaining 
            : CorporateCalculator.calculateDiscretionaryBudget(company))
        : 0;

    $: rdAmount = discretionaryBudget * (budget.rdPercent / 100);
    $: marketingAmount = discretionaryBudget * (budget.marketingPercent / 100);
    $: lobbyingAmount = discretionaryBudget * (budget.lobbyingPercent / 100);
    $: maAmount = discretionaryBudget * (budget.maWarChestPercent / 100);
    $: engineeringAmount = discretionaryBudget * (budget.engineeringPercent / 100);
    $: manufacturingAmount = discretionaryBudget * (budget.manufacturingPercent / 100);
    $: reserveAmount = discretionaryBudget * (budget.reservePercent / 100);
    $: totalPercent = budget.rdPercent + budget.marketingPercent + budget.lobbyingPercent + 
        budget.maWarChestPercent + budget.engineeringPercent + budget.manufacturingPercent + 
        budget.reservePercent;

    function normalizePercentages() {
        if (totalPercent > 100) {
            const scale = 100 / totalPercent;
            budget.rdPercent *= scale;
            budget.marketingPercent *= scale;
            budget.lobbyingPercent *= scale;
            budget.maWarChestPercent *= scale;
            budget.engineeringPercent *= scale;
            budget.manufacturingPercent *= scale;
            budget.reservePercent *= scale;
        }
    }

    // Reactive currency formatter - updates when mode changes
    $: formatCurrency = (amount: number | null | undefined): string => {
        if (amount == null || isNaN(amount)) {
            return '$0.00';
        }
        if (!macro) return `$${amount.toFixed(2)}`;
        const btcPrice = currencyDisplay.getBtcPrice(macro);
        return currencyDisplay.format(amount, btcPrice);
    };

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
                throw new Error('Failed to update budget');
            }

            showSuccess = true;
            setTimeout(() => showSuccess = false, 3000);
        } catch (error) {
            logger.error('Error submitting budget:', error);
            alert('Failed to update budget. Please try again.');
        } finally {
            isSubmitting = false;
        }
    }
</script>

{#if company && macro}
    <div class="space-y-6">
        <div class="flex items-center justify-between">
            <h2 class="text-2xl font-bold">Weekly Budget Allocation</h2>
            {#if showSuccess}
                <div class="text-green-400 text-sm">Budget updated successfully!</div>
            {/if}
        </div>

        <!-- Discretionary Spending -->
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
                <div>
                    <div class="flex justify-between mb-2">
                        <label for="rd-percent" class="text-sm font-medium">R&D: {budget.rdPercent.toFixed(1)}%</label>
                        <span class="text-sm text-gray-400">{formatCurrency(rdAmount)}</span>
                    </div>
                    <input
                        id="rd-percent"
                        type="range"
                        min="0"
                        max="100"
                        step="0.1"
                        bind:value={budget.rdPercent}
                        oninput={normalizePercentages}
                        class="w-full"
                    />
                </div>

                <div>
                    <div class="flex justify-between mb-2">
                        <label for="marketing-percent" class="text-sm font-medium">Marketing: {budget.marketingPercent.toFixed(1)}%</label>
                        <span class="text-sm text-gray-400">{formatCurrency(marketingAmount)}</span>
                    </div>
                    <input
                        id="marketing-percent"
                        type="range"
                        min="0"
                        max="100"
                        step="0.1"
                        bind:value={budget.marketingPercent}
                        oninput={normalizePercentages}
                        class="w-full"
                    />
                </div>

                <div>
                    <div class="flex justify-between mb-2">
                        <label for="lobbying-percent" class="text-sm font-medium">Lobbying: {budget.lobbyingPercent.toFixed(1)}%</label>
                        <span class="text-sm text-gray-400">{formatCurrency(lobbyingAmount)}</span>
                    </div>
                    <input
                        id="lobbying-percent"
                        type="range"
                        min="0"
                        max="100"
                        step="0.1"
                        bind:value={budget.lobbyingPercent}
                        oninput={normalizePercentages}
                        class="w-full"
                    />
                </div>

                <div>
                    <div class="flex justify-between mb-2">
                        <label for="ma-war-chest-percent" class="text-sm font-medium">M&A War Chest: {budget.maWarChestPercent.toFixed(1)}%</label>
                        <span class="text-sm text-gray-400">{formatCurrency(maAmount)}</span>
                    </div>
                    <input
                        id="ma-war-chest-percent"
                        type="range"
                        min="0"
                        max="100"
                        step="0.1"
                        bind:value={budget.maWarChestPercent}
                        oninput={normalizePercentages}
                        class="w-full"
                    />
                </div>

                <div>
                    <div class="flex justify-between mb-2">
                        <label for="engineering-percent" class="text-sm font-medium">Engineering: {budget.engineeringPercent.toFixed(1)}%</label>
                        <span class="text-sm text-gray-400">{formatCurrency(engineeringAmount)}</span>
                    </div>
                    <input
                        id="engineering-percent"
                        type="range"
                        min="0"
                        max="100"
                        step="0.1"
                        bind:value={budget.engineeringPercent}
                        oninput={normalizePercentages}
                        class="w-full"
                    />
                </div>

                <div>
                    <div class="flex justify-between mb-2">
                        <label for="manufacturing-percent" class="text-sm font-medium">Manufacturing: {budget.manufacturingPercent.toFixed(1)}%</label>
                        <span class="text-sm text-gray-400">{formatCurrency(manufacturingAmount)}</span>
                    </div>
                    <input
                        id="manufacturing-percent"
                        type="range"
                        min="0"
                        max="100"
                        step="0.1"
                        bind:value={budget.manufacturingPercent}
                        oninput={normalizePercentages}
                        class="w-full"
                    />
                </div>

                <div>
                    <div class="flex justify-between mb-2">
                        <label for="reserve-percent" class="text-sm font-medium">Reserve: {budget.reservePercent.toFixed(1)}%</label>
                        <span class="text-sm text-gray-400">{formatCurrency(reserveAmount)}</span>
                    </div>
                    <input
                        id="reserve-percent"
                        type="range"
                        min="0"
                        max="100"
                        step="0.1"
                        bind:value={budget.reservePercent}
                        oninput={normalizePercentages}
                        class="w-full"
                    />
                </div>
            </div>
        </div>

        <!-- Workforce Changes -->
        <div class="game-panel p-6">
            <h3 class="text-xl font-semibold mb-4">Workforce Changes</h3>
            <div class="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div>
                    <label for="humans-input" class="text-sm text-gray-400 block mb-2">Humans</label>
                    <input
                        id="humans-input"
                        type="number"
                        bind:value={budget.hiringPlan.humans}
                        class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded"
                        placeholder="0"
                    />
                    <div class="text-xs text-gray-500 mt-1">Current: {company.humanEmployees}</div>
                </div>
                <div>
                    <label for="ai-assistants-input" class="text-sm text-gray-400 block mb-2">AI Assistants</label>
                    <input
                        id="ai-assistants-input"
                        type="number"
                        bind:value={budget.hiringPlan.aiAssistants}
                        class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded"
                        placeholder="0"
                    />
                    <div class="text-xs text-gray-500 mt-1">Current: {company.aiEmployees.assistants}</div>
                </div>
                <div>
                    <label for="ai-workers-input" class="text-sm text-gray-400 block mb-2">AI Workers</label>
                    <input
                        id="ai-workers-input"
                        type="number"
                        bind:value={budget.hiringPlan.aiWorkers}
                        class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded"
                        placeholder="0"
                    />
                    <div class="text-xs text-gray-500 mt-1">Current: {company.aiEmployees.workers}</div>
                </div>
                <div>
                    <label for="ai-managers-input" class="text-sm text-gray-400 block mb-2">AI Managers</label>
                    <input
                        id="ai-managers-input"
                        type="number"
                        bind:value={budget.hiringPlan.aiManagers}
                        class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded"
                        placeholder="0"
                    />
                    <div class="text-xs text-gray-500 mt-1">Current: {company.aiEmployees.managers}</div>
                </div>
                <div>
                    <label for="ai-executives-input" class="text-sm text-gray-400 block mb-2">AI Executives</label>
                    <input
                        id="ai-executives-input"
                        type="number"
                        bind:value={budget.hiringPlan.aiExecutives}
                        class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded"
                        placeholder="0"
                    />
                    <div class="text-xs text-gray-500 mt-1">Current: {company.aiEmployees.executives}</div>
                </div>
            </div>
        </div>

        <!-- Loan Management -->
        <div class="game-panel p-6">
            <h3 class="text-xl font-semibold mb-4">Loan Management</h3>
            <div class="grid grid-cols-2 gap-4">
                <div>
                    <label for="loan-request-input" class="text-sm text-gray-400 block mb-2">Request Loan</label>
                    <input
                        id="loan-request-input"
                        type="number"
                        bind:value={budget.loanRequest}
                        min="0"
                        class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded"
                        placeholder="0"
                    />
                    <div class="text-xs text-gray-500 mt-1">
                        Available Credit: {formatCurrency(company.creditLine - company.creditUsed)}
                    </div>
                </div>
                <div>
                    <label for="loan-repayment-input" class="text-sm text-gray-400 block mb-2">Repay Loan</label>
                    <input
                        id="loan-repayment-input"
                        type="number"
                        bind:value={budget.loanRepayment}
                        min="0"
                        max={company.totalDebt}
                        class="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded"
                        placeholder="0"
                    />
                    <div class="text-xs text-gray-500 mt-1">
                        Current Debt: {formatCurrency(company.totalDebt)}
                    </div>
                </div>
            </div>
        </div>

        <!-- Submit Button -->
        <div class="flex justify-end">
            <button
                onclick={submitBudget}
                disabled={isSubmitting || totalPercent > 100}
                class="px-6 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded font-medium"
            >
                {isSubmitting ? 'Submitting...' : 'Submit Budget'}
            </button>
        </div>
    </div>
{:else}
    <div class="game-panel p-6">
        <div class="text-center text-gray-400">Loading budget data...</div>
    </div>
{/if}
