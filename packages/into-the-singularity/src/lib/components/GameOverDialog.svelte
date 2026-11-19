<script lang="ts">
    import { Modal } from 'shared-ui';
    import { getGameEndReasonText, formatGameEndDate } from '#lib/composables/useGameEndState.js';
    import type { StandingRow, MyEndStats } from '#lib/composables/game-end/endGameSummary.js';
    import type { GameEvent } from '#lib/game/types.js';
    import { buildHumanityWipeoutExplanation } from '#lib/game/macro/humanityWipeoutExplanation.js';
    import EndGameSummaryPanels from './game-end/EndGameSummaryPanels.svelte';
    import type { CurrencyScaleTooltipMode } from 'shared-ui/utils/currencyScaleTooltip';

    interface Props {
        isOpen: boolean;
        onClose: () => void;
        winnerName: string | null;
        isTie: boolean;
        /** Raw end reason from server (last_standing | end_year | tie | singularity). */
        endReason?: string;
        /** Game date when the game ended (e.g. from last state currentDate). */
        endDate?: Date | string | null;
        /** When set, winner name could not be resolved; shown so the bug can be fixed at the source. */
        diagnosticMessage?: string | null;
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
        /** For humanity_wipeout narrative (from final game state). */
        eventLog?: readonly GameEvent[];
        occurredEventIds?: readonly string[];
        /** Stable salt for generic wipeout copy (e.g. gameId). */
        explanationVariantSalt?: string;
    }

    let {
        isOpen,
        onClose,
        winnerName,
        isTie,
        endReason,
        endDate = null,
        diagnosticMessage = null,
        standings = [],
        myStats = null,
        formatCurrency = (n: number) => String(n),
        currencyScaleTooltipMode = 'usdFiat',
        onPlayAgain,
        onViewRecap,
        eventLog = [],
        occurredEventIds = undefined,
        explanationVariantSalt = undefined
    }: Props = $props();

    const reasonText = $derived(getGameEndReasonText(endReason));
    const humanityWipeoutNarrative = $derived(
        endReason === 'humanity_wipeout'
            ? buildHumanityWipeoutExplanation(eventLog, {
                  occurredEventIds,
                  variantSalt: explanationVariantSalt
              })
            : null
    );
    const dateText = $derived(formatGameEndDate(endDate ?? undefined));

    const message = $derived(
        endReason === 'humanity_wipeout'
            ? 'Everyone loses – humanity was wiped out.'
            : endReason === 'all_humans_out'
              ? 'All human players went bankrupt or left. Game over.'
              : isTie
                ? 'All players went bankrupt.'
                : winnerName
                  ? `Game over – ${winnerName} won.`
                  : 'Game over – A winner was declared.'
    );
</script>

<Modal {isOpen} title="Game Over" showHeader={true} showCloseButton={true} width="420px" onclose={onClose}>
    <div class="game-over-content" data-testid="game-over-result">
        <p class="result-text">{message}</p>
        {#if humanityWipeoutNarrative}
            <p class="wipeout-narrative" data-testid="game-over-wipeout-narrative">{humanityWipeoutNarrative}</p>
        {/if}
        {#if dateText}
            <p class="end-date">Game ended on {dateText}.</p>
        {/if}
        <p class="reason" data-testid="game-over-end-reason">Why: {reasonText}</p>
        {#if diagnosticMessage}
            <p class="diagnostic" data-testid="game-over-diagnostic">Diagnostic (fix at source): {diagnosticMessage}</p>
        {/if}

        <EndGameSummaryPanels
            variant="defeat"
            standingsColumns="compact"
            {standings}
            {myStats}
            {formatCurrency}
            {currencyScaleTooltipMode}
        />

        <div class="cta-row">
            {#if onViewRecap}
                <button
                    type="button"
                    class="cta-btn secondary"
                    data-testid="game-over-view-recap"
                    onclick={onViewRecap}
                >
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
    .game-over-content {
        text-align: center;
        padding: 1.25rem 1.5rem 1.5rem;
        border-radius: 8px;
        border: 1px solid rgba(148, 163, 184, 0.4);
        background: rgba(51, 65, 85, 0.3);
    }

    .result-text {
        font-size: 1rem;
        font-weight: normal;
        margin: 0;
        line-height: 1.5;
        color: #e2e8f0;
    }

    .wipeout-narrative {
        font-size: 0.9rem;
        margin: 0.75rem 0 0;
        line-height: 1.55;
        color: #cbd5e1;
        text-align: left;
    }

    .end-date {
        font-size: 0.9rem;
        margin: 0.5rem 0 0;
        color: #94a3b8;
    }

    .reason {
        font-size: 0.85rem;
        margin: 0.75rem 0 0;
        color: #94a3b8;
        line-height: 1.4;
    }

    .diagnostic {
        font-size: 0.75rem;
        margin: 0.75rem 0 0;
        padding: 0.5rem;
        border-radius: 4px;
        background: rgba(251, 191, 36, 0.15);
        color: #fcd34d;
        word-break: break-all;
        text-align: left;
    }

    :global(.game-over-content .end-game-summary) {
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
        background: rgba(148, 163, 184, 0.2);
        color: #e2e8f0;
        border: 1px solid rgba(148, 163, 184, 0.4);
    }

    .cta-btn.primary:hover {
        background: rgba(148, 163, 184, 0.3);
    }

    .cta-btn.secondary {
        background: rgba(30, 41, 59, 0.6);
        color: #e2e8f0;
        border: 1px solid rgba(148, 163, 184, 0.35);
    }

    .cta-btn.secondary:hover {
        background: rgba(51, 65, 85, 0.7);
    }
</style>
