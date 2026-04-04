<script lang="ts">
    import type { Company, MacroState, WeeklyBudget } from '$lib/game/types';
    import { formatBitcoinAmount } from '$lib/game/utils/currencyDisplay';
    import { CurrencyAmount } from 'shared-ui';

    interface Props {
        budget: WeeklyBudget;
        maxLoanRequest: number;
        stepLoanRequest: number;
        maxLoanRepay: number;
        stepLoanRepay: number;
        company: Company;
        macro: MacroState | null;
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
        macro,
        formatCurrency,
        onBudgetChange
    }: Props = $props();

    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const formatAmount = $derived((amount: number | null | undefined) =>
        isBitcoinStandard ? formatBitcoinAmount(amount ?? 0) : formatCurrency(amount)
    );
    const currencyScaleMode = $derived(isBitcoinStandard ? ('compact' as const) : ('usdFiat' as const));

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

<div class="game-panel p-4">
    <h3 class="text-lg font-semibold mb-2">Loan Management</h3>
    <div class="grid grid-cols-2 gap-3">
        <div>
            <div class="flex justify-between mb-1">
                <label for="loan-request-input" class="text-xs text-gray-400">Request Loan</label>
                <span class="text-xs font-medium tabular-nums">
                    <CurrencyAmount
                        value={formatAmount(budget.loanRequest)}
                        scaleAmount={budget.loanRequest}
                        scaleTooltipMode={currencyScaleMode}
                    />
                </span>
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
            <div class="text-xs text-gray-500 mt-0.5">
                Available Credit: <CurrencyAmount
                    value={formatAmount(maxLoanRequest)}
                    scaleAmount={maxLoanRequest}
                    scaleTooltipMode={currencyScaleMode}
                />
            </div>
        </div>
        <div>
            <div class="flex justify-between mb-1">
                <label for="loan-repayment-input" class="text-xs text-gray-400">Repay Loan</label>
                <span class="text-xs font-medium tabular-nums">
                    <CurrencyAmount
                        value={formatAmount(budget.loanRepayment)}
                        scaleAmount={budget.loanRepayment}
                        scaleTooltipMode={currencyScaleMode}
                    />
                </span>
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
            <div class="text-xs text-gray-500 mt-0.5">
                Current Debt: <CurrencyAmount
                    value={formatAmount(company.totalDebt)}
                    scaleAmount={company.totalDebt}
                    scaleTooltipMode={currencyScaleMode}
                />
            </div>
        </div>
    </div>
</div>
