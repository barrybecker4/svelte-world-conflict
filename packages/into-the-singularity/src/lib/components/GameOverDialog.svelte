<script lang="ts">
    import { Modal } from 'shared-ui';

    interface Props {
        isOpen: boolean;
        onClose: () => void;
        winnerName: string | null;
        isTie: boolean;
        /** When set, winner name could not be resolved; shown so the bug can be fixed at the source. */
        diagnosticMessage?: string | null;
    }

    let { isOpen, onClose, winnerName, isTie, diagnosticMessage = null }: Props = $props();

    const message = $derived(
        isTie
            ? 'All players went bankrupt.'
            : winnerName
              ? `Game over – ${winnerName} won.`
              : 'Game over – A winner was declared.'
    );
</script>

<Modal
    isOpen={isOpen}
    title="Game Over"
    showHeader={true}
    showCloseButton={true}
    width="380px"
    onclose={onClose}
>
    <div class="game-over-content" data-testid="game-over-result">
        <p class="result-text">{message}</p>
        {#if diagnosticMessage}
            <p class="diagnostic" data-testid="game-over-diagnostic">Diagnostic (fix at source): {diagnosticMessage}</p>
        {/if}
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
</style>
