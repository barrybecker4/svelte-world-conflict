<script lang="ts">
    import { Button } from 'shared-ui';
    import GameModal from './GameModal.svelte';

    interface Props {
        isOpen: boolean;
        onConfirm: () => void;
        onCancel: () => void;
    }

    let { isOpen, onConfirm, onCancel }: Props = $props();

    function handleConfirm() {
        onConfirm();
    }

    function handleCancel() {
        onCancel();
    }

    function handleClose() {
        handleCancel();
    }
</script>

<GameModal {isOpen} title="Declare Bankruptcy?" onclose={handleClose} width="400px">
    <div class="bankruptcy-content">
        <p>Are you sure you want to declare bankruptcy?</p>
        <p class="warning-text">This action cannot be undone. You will be eliminated from the game.</p>
    </div>

    {#snippet footer()}
        <Button variant="secondary" onclick={handleCancel}>Cancel</Button>
        <Button variant="danger" onclick={handleConfirm}>Declare Bankruptcy</Button>
    {/snippet}
</GameModal>

<style>
    .bankruptcy-content {
        padding: 1rem 0;
        color: #e5e7eb;
    }

    .bankruptcy-content p {
        margin: 0 0 1rem 0;
        line-height: 1.5;
        text-align: center;
    }

    .warning-text {
        color: #f87171;
        font-size: 0.9rem;
        font-style: italic;
    }
</style>

