<script lang="ts">
    import { Button, Modal } from 'shared-ui';

    interface Props {
        isOpen: boolean;
        isProcessing?: boolean;
        onConfirm: () => void;
        onCancel: () => void;
    }

    let { isOpen, isProcessing = false, onConfirm, onCancel }: Props = $props();

    function handleConfirm() {
        if (isProcessing) return;
        onConfirm();
    }

    function handleCancel() {
        if (isProcessing) return;
        onCancel();
    }

    function handleClose() {
        handleCancel();
    }
</script>

<Modal {isOpen} title="Declare Bankruptcy?" onclose={handleClose} width="420px">
    <div class="content">
        <p>Are you sure you want to declare bankruptcy and quit playing this game?</p>
        <p class="warning">
            This action cannot be undone. You can keep watching the game after you quit, or leave back to the home page.
        </p>
    </div>

    {#snippet footer()}
        <Button variant="secondary" onclick={handleCancel} disabled={isProcessing}>Cancel</Button>
        <Button variant="danger" onclick={handleConfirm} disabled={isProcessing}>
            {isProcessing ? 'Declaring…' : 'Declare Bankruptcy'}
        </Button>
    {/snippet}
</Modal>

<style>
    .content {
        padding: 1rem 0;
        color: #e5e7eb;
    }

    .content p {
        margin: 0 0 1rem 0;
        line-height: 1.5;
        text-align: center;
    }

    .warning {
        color: #f87171;
        font-size: 0.9rem;
        font-style: italic;
    }
</style>

