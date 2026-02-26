<script lang="ts">
    import type { Company, WeeklyBudget } from '$lib/game/types';
    import CurrencyAmount from '$lib/components/CurrencyAmount.svelte';

    interface Props {
        budget: WeeklyBudget;
        maxLoanRequest: number;
        stepLoanRequest: number;
        maxLoanRepay: number;
        stepLoanRepay: number;
        company: Company;
        formatCurrency: (amount: number | null | undefined) => string;
        onBudgetChange: () => void;
    }

    let {
        budget,
        maxLoanRequest,
        stepLoanRequest,
        maxLoanRepay,
        stepLoanRepay,
        company,
        formatCurrency,
        onBudgetChange
    }: Props = $props();

    function handleLoanRequestInput(event: Event) {
        const target = event.target as HTMLInputElement;
        const value = parseFloat(target.value);
        budget.loanRequest = Math.min(value, maxLoanRequest);
        onBudgetChange();
    }

    function handleLoanRepaymentInput(event: Event) {
        const target = event.target as HTMLInputElement;
        const value = parseFloat(target.value);
        budget.loanRepayment = Math.min(value, maxLoanRepay);
        onBudgetChange();
    }
</script>

<div class="game-panel p-6">
    <h3 class="text-xl font-semibold mb-4">Loan Management</h3>
    <div class="grid grid-cols-2 gap-4">
        <div>
            <div class="flex justify-between mb-2">
                <label for="loan-request-input" class="text-sm text-gray-400">Request Loan</label>
                <span class="text-sm font-medium tabular-nums">{formatCurrency(budget.loanRequest)}</span>
            </div>
            <input
                id="loan-request-input"
                type="range"
                min="0"
                max={maxLoanRequest}
                step={stepLoanRequest}
                value={Math.min(budget.loanRequest, maxLoanRequest)}
                oninput={handleLoanRequestInput}
                class="w-full cursor-pointer"
            />
            <div class="text-xs text-gray-500 mt-1">
                Available Credit: <CurrencyAmount value={formatCurrency(maxLoanRequest)} />
            </div>
        </div>
        <div>
            <div class="flex justify-between mb-2">
                <label for="loan-repayment-input" class="text-sm text-gray-400">Repay Loan</label>
                <span class="text-sm font-medium tabular-nums">{formatCurrency(budget.loanRepayment)}</span>
            </div>
            <input
                id="loan-repayment-input"
                type="range"
                min="0"
                max={maxLoanRepay}
                step={stepLoanRepay}
                value={Math.min(budget.loanRepayment, maxLoanRepay)}
                oninput={handleLoanRepaymentInput}
                class="w-full cursor-pointer"
            />
            <div class="text-xs text-gray-500 mt-1">
                Current Debt: <CurrencyAmount value={formatCurrency(company.totalDebt)} />
            </div>
        </div>
    </div>
</div>
