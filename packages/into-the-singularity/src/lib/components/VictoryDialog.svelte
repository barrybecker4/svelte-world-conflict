<script lang="ts">
    import { Modal } from 'shared-ui';
    import { getGameEndReasonText, formatGameEndDate } from '$lib/composables/useGameEndState';
    import type { StandingRow, MyEndStats } from '$lib/composables/game-end/endGameSummary';
    import EndGameSummaryPanels from './game-end/EndGameSummaryPanels.svelte';
    import type { CurrencyScaleTooltipMode } from 'shared-ui/utils/currencyScaleTooltip';

    interface Props {
        isOpen: boolean;
        onClose: () => void;
        /** Raw end reason from server (last_standing | end_year | singularity). */
        reason?: string;
        /** Game date when the game ended (e.g. from last state currentDate). */
        endDate?: Date | string | null;
        /** Final standings by net worth (optional). */
        standings?: StandingRow[];
        /** Current player's end-game stats (optional). */
        myStats?: MyEndStats | null;
        /** Format net worth for display. */
        formatCurrency?: (amount: number) => string;
        currencyScaleTooltipMode?: CurrencyScaleTooltipMode;
        /** Called when user clicks "Play again". */
        onPlayAgain?: () => void;
        /** Opens full-screen recap (closes this modal). */
        onViewRecap?: () => void;
    }

    let {
        isOpen,
        onClose,
        reason = 'last_standing',
        endDate = null,
        standings = [],
        myStats = null,
        formatCurrency = (n: number) => String(n),
        currencyScaleTooltipMode = 'usdFiat',
        onPlayAgain,
        onViewRecap
    }: Props = $props();

    const reasonText = $derived(getGameEndReasonText(reason));
    const dateText = $derived(formatGameEndDate(endDate ?? undefined));

    const message = $derived(
        reason === 'end_year'
            ? 'Congratulations! You had the most assets at the end year.'
            : reason === 'singularity'
              ? 'Congratulations! You had the most assets when the technological singularity was reached.'
              : 'Congratulations! You are the last company standing.'
    );
</script>

<Modal
    isOpen={isOpen}
    title="Victory!"
    showHeader={true}
    showCloseButton={true}
    width="420px"
    onclose={onClose}
>
    <div class="victory-content" data-testid="game-result">
        <div class="result-icon" aria-hidden="true">🏆</div>
        <p class="result-text">{message}</p>
        {#if dateText}
            <p class="end-date">Game ended on {dateText}.</p>
        {/if}
        <p class="reason" data-testid="victory-end-reason">Why: {reasonText}</p>

        <EndGameSummaryPanels
            variant="victory"
            standingsColumns="compact"
            {standings}
            {myStats}
            {formatCurrency}
            {currencyScaleTooltipMode}
        />

        <div class="cta-row">
            {#if onViewRecap}
                <button type="button" class="cta-btn secondary" data-testid="victory-view-recap" onclick={onViewRecap}>
                    View full recap
                </button>
            {/if}
            {#if onPlayAgain}
                <button type="button" class="cta-btn primary" onclick={onPlayAgain}>Play again</button>
            {/if}
        </div>
    </div>
</Modal>

<style>
    .victory-content {
        text-align: center;
        padding: 1.25rem 1.5rem 1.5rem;
        border-radius: 8px;
        border: 1px solid rgba(34, 197, 94, 0.4);
        background: rgba(34, 197, 94, 0.15);
    }

    .result-icon {
        font-size: 3rem;
        line-height: 1;
        margin: 0 auto 1rem;
        display: block;
    }

    .result-text {
        font-size: 1rem;
        font-weight: normal;
        margin: 0;
        line-height: 1.5;
        color: #22c55e;
    }

    .end-date {
        font-size: 0.9rem;
        margin: 0.5rem 0 0;
        color: rgba(34, 197, 94, 0.9);
    }

    .reason {
        font-size: 0.85rem;
        margin: 0.75rem 0 0;
        color: rgba(34, 197, 94, 0.85);
        line-height: 1.4;
    }

    :global(.victory-content .end-game-summary) {
        text-align: left;
    }

    .cta-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        justify-content: center;
        margin-top: 1rem;
    }

    .cta-btn {
        padding: 0.5rem 1rem;
        border-radius: 8px;
        font-weight: 500;
        cursor: pointer;
        border: none;
        font-size: 0.9rem;
    }

    .cta-btn.primary {
        background: rgba(34, 197, 94, 0.25);
        color: #22c55e;
        border: 1px solid rgba(34, 197, 94, 0.5);
    }

    .cta-btn.primary:hover {
        background: rgba(34, 197, 94, 0.35);
    }

    .cta-btn.secondary {
        background: rgba(15, 23, 42, 0.5);
        color: #e2e8f0;
        border: 1px solid rgba(148, 163, 184, 0.4);
    }

    .cta-btn.secondary:hover {
        background: rgba(30, 41, 59, 0.7);
    }
</style>
