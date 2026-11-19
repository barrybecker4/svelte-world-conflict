<script lang="ts">
    import type { Company, MacroState } from '#lib/game/types.js';
    import { formatBitcoinAmount } from '#lib/game/utils/currencyDisplay.js';
    import { CurrencyAmount, Modal, Button } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';
    import { updateGameState } from '#lib/stores/gameState.js';
    import { computeLoanTerms, LOAN_TERM_MAX_YEARS, LOAN_TERM_MIN_YEARS } from '#lib/game/market/companyLoanMath.js';
    import { getAvailableCredit } from '#lib/game/market/companyLoanLifecycle.js';

    interface Props {
        gameId: string | null | undefined;
        playerId: string | null | undefined;
        company: Company;
        macro: MacroState | null;
        formatCurrency: (amount: number | null | undefined) => string;
        embedded?: boolean;
    }

    let { gameId, playerId, company, macro, formatCurrency, embedded = false }: Props = $props();

    const isBitcoinStandard = $derived(macro?.monetaryStandard === 'bitcoin');
    const formatAmount = $derived((amount: number | null | undefined) =>
        isBitcoinStandard ? formatBitcoinAmount(amount ?? 0) : formatCurrency(amount)
    );
    const currencyScaleMode = $derived(isBitcoinStandard ? ('compact' as const) : ('usdFiat' as const));

    let showLoanModal = $state(false);
    let principalDraft = $state(0);
    let termYears = $state(5);
    let actionError = $state<string | null>(null);
    let isSubmitting = $state(false);

    const availableCredit = $derived(getAvailableCredit(company));
    const stepPrincipal = $derived(Math.max(1, Math.floor(availableCredit / 500) || 1));
    const preview = $derived.by(() => {
        if (!macro || principalDraft <= 0) return null;
        return computeLoanTerms(company, macro, principalDraft, termYears);
    });

    const activeLoans = $derived(company.activeLoans ?? []);
    const canUseActions = $derived(Boolean(gameId && playerId && company.status === 'active'));

    function openModal() {
        actionError = null;
        principalDraft = Math.min(availableCredit, Math.max(stepPrincipal, Math.floor(availableCredit * 0.1)));
        if (principalDraft <= 0) principalDraft = 0;
        termYears = 5;
        showLoanModal = true;
    }

    async function submitLoan() {
        if (!gameId || !playerId || !macro) return;
        if (principalDraft <= 0 || principalDraft > availableCredit) {
            actionError = 'Invalid amount';
            return;
        }
        isSubmitting = true;
        actionError = null;
        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'loan_originate',
                    playerId,
                    data: { principal: principalDraft, termYears }
                })
            });
            const data = (await response.json().catch(() => ({}))) as {
                error?: string;
                gameState?: import('#lib/game/types.js').GameStateData;
            };
            if (!response.ok) {
                actionError = data.error ?? 'Loan request failed';
                return;
            }
            if (data.gameState && playerId) {
                updateGameState(data.gameState, playerId, gameId);
            }
            showLoanModal = false;
        } catch (e) {
            logger.error('loan_originate', e);
            actionError = 'Request failed';
        } finally {
            isSubmitting = false;
        }
    }

    async function payOffLoan(loanId: string) {
        if (!gameId || !playerId) return;
        isSubmitting = true;
        actionError = null;
        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'loan_payoff',
                    playerId,
                    data: { loanId }
                })
            });
            const data = (await response.json().catch(() => ({}))) as {
                error?: string;
                gameState?: import('#lib/game/types.js').GameStateData;
            };
            if (!response.ok) {
                actionError = data.error ?? 'Payoff failed';
                return;
            }
            if (data.gameState && playerId) {
                updateGameState(data.gameState, playerId, gameId);
            }
        } catch (e) {
            logger.error('loan_payoff', e);
            actionError = 'Request failed';
        } finally {
            isSubmitting = false;
        }
    }
</script>

<div class={embedded ? 'py-4' : 'game-panel p-4'}>
    <div class="flex flex-wrap items-center justify-between gap-2 {embedded ? 'mb-2' : 'mb-3'}">
        <h3 class={embedded ? 'text-sm font-semibold' : 'text-lg font-semibold'}>Loans</h3>
        <button
            type="button"
            class="rounded-md bg-violet-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-600 disabled:opacity-40"
            disabled={!canUseActions || availableCredit <= 0 || isSubmitting}
            onclick={openModal}
        >
            Take a loan
        </button>
    </div>

    {#if actionError}
        <p class="mb-2 text-sm text-red-400" role="alert">{actionError}</p>
    {/if}

    <div class="text-xs text-gray-500 {embedded ? 'mb-2' : 'mb-3'}">
        Available credit:
        <CurrencyAmount
            value={formatAmount(availableCredit)}
            scaleAmount={availableCredit}
            scaleTooltipMode={currencyScaleMode}
        />
        · payments deducted automatically from weekly cash flow.
    </div>

    {#if activeLoans.length === 0}
        <p class="text-sm text-gray-400">No active loans.</p>
    {:else}
        <ul class="space-y-2">
            {#each activeLoans as loan (loan.id)}
                <li
                    class="flex flex-wrap items-center justify-between gap-2 rounded border border-gray-700/60 bg-gray-800/40 px-3 py-2 text-sm"
                >
                    <div class="min-w-0 flex-1 space-y-0.5">
                        <div class="font-medium tabular-nums">
                            Balance
                            <CurrencyAmount
                                value={formatAmount(loan.principalRemaining)}
                                scaleAmount={loan.principalRemaining}
                                scaleTooltipMode={currencyScaleMode}
                            />
                        </div>
                        <div class="text-xs text-gray-500">
                            {(loan.annualRate * 100).toFixed(2)}% nominal · weekly
                            <CurrencyAmount
                                value={formatAmount(loan.weeklyPayment)}
                                scaleAmount={loan.weeklyPayment}
                                scaleTooltipMode={currencyScaleMode}
                            />
                            · {loan.weeksRemaining} wk left
                        </div>
                    </div>
                    <button
                        type="button"
                        class="shrink-0 rounded border border-gray-600 px-2 py-1 text-xs text-gray-200 hover:bg-gray-700 disabled:opacity-40"
                        disabled={!canUseActions || isSubmitting || company.cash < loan.principalRemaining}
                        onclick={() => payOffLoan(loan.id)}
                    >
                        Pay off early
                    </button>
                </li>
            {/each}
        </ul>
    {/if}
</div>

<Modal
    isOpen={showLoanModal}
    title="New loan"
    width="min(92vw, 440px)"
    height="min(80vh, 520px)"
    onclose={() => (showLoanModal = false)}
>
    <div class="space-y-4 py-1">
        <div>
            <div class="mb-1 flex justify-between">
                <label for="loan-principal-range" class="text-xs text-gray-400">Principal</label>
                <span class="text-xs font-medium tabular-nums">
                    <CurrencyAmount
                        value={formatAmount(principalDraft)}
                        scaleAmount={principalDraft}
                        scaleTooltipMode={currencyScaleMode}
                    />
                </span>
            </div>
            <input
                id="loan-principal-range"
                type="range"
                min="0"
                max={availableCredit}
                step={stepPrincipal}
                bind:value={principalDraft}
                class="w-full cursor-pointer"
                disabled={availableCredit <= 0}
            />
        </div>
        <div>
            <div class="mb-1 flex justify-between">
                <label for="loan-term-range" class="text-xs text-gray-400">Term (years)</label>
                <span class="text-xs font-medium tabular-nums">{termYears}</span>
            </div>
            <input
                id="loan-term-range"
                type="range"
                min={LOAN_TERM_MIN_YEARS}
                max={LOAN_TERM_MAX_YEARS}
                step="1"
                bind:value={termYears}
                class="w-full cursor-pointer"
            />
        </div>
        {#if preview && macro}
            <div class="space-y-1 rounded bg-gray-800/60 px-3 py-2 text-xs text-gray-300">
                <div>Nominal annual rate: {(preview.annualRate * 100).toFixed(2)}%</div>
                <div>
                    Weekly payment (approx.):
                    <CurrencyAmount
                        value={formatAmount(preview.weeklyPayment)}
                        scaleAmount={preview.weeklyPayment}
                        scaleTooltipMode={currencyScaleMode}
                    />
                </div>
            </div>
        {/if}
    </div>
    {#snippet footer()}
        <Button variant="secondary" onclick={() => (showLoanModal = false)} disabled={isSubmitting}>Cancel</Button>
        <Button variant="primary" onclick={() => void submitLoan()} disabled={isSubmitting || principalDraft <= 0}>
            {isSubmitting ? '…' : 'Confirm'}
        </Button>
    {/snippet}
</Modal>
