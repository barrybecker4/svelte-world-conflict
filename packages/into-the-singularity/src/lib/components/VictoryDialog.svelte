<script lang="ts">
    import { Modal } from 'shared-ui';

    interface Props {
        isOpen: boolean;
        onClose: () => void;
        reason?: 'last_standing' | 'end_year';
    }

    let { isOpen, onClose, reason = 'last_standing' }: Props = $props();

    const message = $derived(
        reason === 'end_year'
            ? 'Congratulations! You had the most assets at the end year.'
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
</style>
