<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import { Modal } from 'shared-ui';
    import { Button } from 'shared-ui';

    const dispatch = createEventDispatcher();

    let { isOpen = false, propertyName = '', propertyPrice = 0, canAfford = true }: {
        isOpen?: boolean;
        propertyName?: string;
        propertyPrice?: number;
        canAfford?: boolean;
    } = $props();

    function handleBuy() {
        dispatch('buy');
    }

    function handleDecline() {
        dispatch('decline');
    }
</script>

<Modal {isOpen} title="Buy Property" onclose={handleDecline}>
    <div class="buy-property-content">
        <p>You landed on <strong>{propertyName}</strong></p>
        <p>Price: <strong>{propertyPrice} credits</strong></p>
        
        {#if !canAfford}
            <p class="error">Insufficient credits!</p>
        {/if}
    </div>
    
    <div slot="footer" class="modal-footer">
        <Button variant="primary" onclick={handleBuy} disabled={!canAfford}>
            Buy
        </Button>
        <Button variant="ghost" onclick={handleDecline}>
            Decline
        </Button>
    </div>
</Modal>

<style>
    .buy-property-content {
        padding: 1rem 0;
    }

    .error {
        color: #ef4444;
        font-weight: 600;
    }

    .modal-footer {
        display: flex;
        gap: 1rem;
        justify-content: flex-end;
    }
</style>

