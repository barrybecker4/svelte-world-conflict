<script lang="ts">
    import { currentCompany, macroState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { CorporateCalculator } from '$lib/game/CorporateCalculator';
    import { calculateLoanCost } from '$lib/game/loans';
    import { page } from '$app/stores';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type { WeeklyBudget } from '$lib/game/types';
    import { logger } from 'multiplayer-framework/shared';
    import { formatCurrency as formatCurrencyUtil } from '$lib/utils/currencyFormatting';
    import DiscretionarySpendingSection from './DiscretionarySpendingSection.svelte';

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
    });

    let isSubmitting = $state(false);
    let showSuccess = $state(false);
    let hasUserModified = $state(false);
    let lastCompanyId = $state<string | null>(null);

    // Initialize budget from company - only when company ID changes or on first load
    // This prevents WebSocket updates from resetting user's in-progress changes
    $effect(() => {
        if (company) {
            const currentCompanyId = company.id;
            // Only reset budget if:
            // 1. This is the first time we see a company (lastCompanyId is null)
            // 2. The company ID changed (different company)
            // 3. User hasn't modified the budget yet (hasUserModified is false)
            if (lastCompanyId === null || lastCompanyId !== currentCompanyId || !hasUserModified) {
                budget = { ...company.weeklyBudget };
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

    let totalPercent = $derived(budget.rdPercent + budget.marketingPercent + budget.lobbyingPercent + 
        budget.maWarChestPercent + budget.engineeringPercent + budget.manufacturingPercent + 
        budget.reservePercent);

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
    let formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));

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

            // Reset modification flag after successful submission
            // This allows future WebSocket updates to update the budget if user hasn't made new changes
            hasUserModified = false;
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

        <DiscretionarySpendingSection
            {budget}
            {discretionaryBudget}
            {totalPercent}
            {formatCurrency}
            {normalizePercentages}
            onBudgetChange={() => { hasUserModified = true; }}
        />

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
