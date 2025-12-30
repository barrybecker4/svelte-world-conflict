<script lang="ts">
    import { Modal } from 'shared-ui';
    import { Button } from 'shared-ui';
    import { formatCredits } from '$lib/formatUtils';

    let { isOpen = false, propertyName = '', rent = 0, canAfford = true, onpay }: {
        isOpen?: boolean;
        propertyName?: string;
        rent?: number;
        canAfford?: boolean;
        onpay?: () => void;
    } = $props();

    function handlePay() {
        onpay?.();
    }
</script>

<Modal {isOpen} title="Pay Tax" showCloseButton={false} customClass="pay-tax-modal" onclose={() => {}}>
    <div class="pay-rent-content">
        <p>You landed on <strong>{propertyName}</strong></p>
        <p>Tax: <strong>{formatCredits(rent)} credits</strong></p>
    </div>
    
    {#snippet footer()}
        <Button variant="primary" onclick={handlePay}>
            Pay
        </Button>
    {/snippet}
</Modal>

<style>
    .pay-rent-content {
        padding: 1rem 0;
    }

    /* Reduce header height for this modal */
    :global(.pay-tax-modal .modal-header-section) {
        padding: 4px 16px !important;
    }

    :global(.pay-tax-modal .modal-header-section .section-header) {
        min-height: 32px !important;
        margin-bottom: 0 !important;
    }

    :global(.pay-tax-modal .modal-header-section .section-title) {
        font-size: 1rem !important;
        line-height: 1.2 !important;
        margin: 0 !important;
    }
</style>

