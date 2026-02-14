<script lang="ts">
    import { Modal } from 'shared-ui';

    interface Props {
        isOpen: boolean;
        onClose: () => void;
        winnerName: string | null;
        isTie: boolean;
    }

    let { isOpen, onClose, winnerName, isTie }: Props = $props();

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
</style>
