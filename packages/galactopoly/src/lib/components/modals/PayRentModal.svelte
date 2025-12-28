<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import { Modal } from 'shared-ui';
    import { Button } from 'shared-ui';

    const dispatch = createEventDispatcher();

    let { isOpen = false, propertyName = '', rent = 0, canAfford = true }: {
        isOpen?: boolean;
        propertyName?: string;
        rent?: number;
        canAfford?: boolean;
    } = $props();

    function handlePay() {
        dispatch('pay');
    }

    function handleMortgage() {
        dispatch('mortgage');
    }
</script>

<Modal {isOpen} title="Pay Rent" onclose={() => {}}>
    <div class="pay-rent-content">
        <p>You landed on <strong>{propertyName}</strong></p>
        <p>Rent: <strong>{rent} credits</strong></p>
        
        {#if !canAfford}
            <p class="error">Insufficient credits! You may need to mortgage properties.</p>
            <Button variant="secondary" onclick={handleMortgage}>
                Mortgage Properties
            </Button>
        {/if}
    </div>
    
    <div slot="footer" class="modal-footer">
        {#if canAfford}
            <Button variant="primary" onclick={handlePay}>
                Pay {rent} Credits
            </Button>
        {/if}
    </div>
</Modal>

<style>
    .pay-rent-content {
        padding: 1rem 0;
    }

    .error {
        color: #ef4444;
        font-weight: 600;
        margin: 1rem 0;
    }

    .modal-footer {
        display: flex;
        gap: 1rem;
        justify-content: flex-end;
    }
</style>

