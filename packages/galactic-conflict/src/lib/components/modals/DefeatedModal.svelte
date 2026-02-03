<script lang="ts">
    import { Modal } from 'shared-ui';

    interface Props {
        isOpen: boolean;
        onclose: () => void;
    }

    let { isOpen, onclose }: Props = $props();
</script>

<Modal
    {isOpen}
    title="Defeated"
    onclose={onclose}
    width="380px"
    customClass="defeated-modal"
>
    <div class="defeated-content" data-testid="defeated-modal">
        <p class="message">All your planets were conquered and ships destroyed.</p>
        <p class="submessage">You can continue watching the rest of the game.</p>
    </div>
</Modal>

<style>
    /* Header: title and close button on one line, vertically aligned */
    :global(.defeated-modal .modal-header-section) {
        padding: 8px 16px !important;
        display: flex !important;
        flex-direction: row !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 8px !important;
    }

    :global(.defeated-modal .modal-header-section .section-header) {
        margin-bottom: 0 !important;
        min-height: auto !important;
        display: flex !important;
        align-items: center !important;
        flex: 0 0 auto !important;
    }

    :global(.defeated-modal .modal-header-section .section-title) {
        font-size: 1.25rem !important;
        line-height: 1.2 !important;
        margin: 0 !important;
    }

    :global(.defeated-modal .modal-header-section .section-content) {
        display: none !important;
    }

    :global(.defeated-modal .modal-header-section .section-actions) {
        margin-top: 0 !important;
        margin-left: auto !important;
        display: flex !important;
        align-items: center !important;
        flex: 0 0 auto !important;
    }

    .defeated-content {
        text-align: center;
        padding: 1.25rem 1.5rem 1.5rem;
        border-radius: 8px;
        border: 1px solid rgba(239, 68, 68, 0.4);
        background: rgba(239, 68, 68, 0.15);
    }

    .message {
        font-size: 1rem;
        font-weight: 500;
        margin: 0 0 0.5rem;
        line-height: 1.5;
        color: #e5e7eb;
    }

    .submessage {
        font-size: 0.9rem;
        margin: 0;
        color: #9ca3af;
        line-height: 1.4;
    }
</style>
