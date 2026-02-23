<script lang="ts">
    import { Modal } from 'shared-ui';
    import { getGameEndReasonText, formatGameEndDate } from '$lib/composables/useGameEndState';

    interface Props {
        isOpen: boolean;
        onClose: () => void;
        /** Raw end reason from server (last_standing | end_year | singularity). */
        reason?: string;
        /** Game date when the game ended (e.g. from last state currentDate). */
        endDate?: Date | string | null;
    }

    let { isOpen, onClose, reason = 'last_standing', endDate = null }: Props = $props();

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
    width="380px"
    onclose={onClose}
>
    <div class="victory-content" data-testid="game-result">
        <div class="result-icon" aria-hidden="true">🏆</div>
        <p class="result-text">{message}</p>
        {#if dateText}
            <p class="end-date">Game ended on {dateText}.</p>
        {/if}
        <p class="reason" data-testid="victory-end-reason">Why: {reasonText}</p>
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
</style>
