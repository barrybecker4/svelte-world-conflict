<script lang="ts">
    import GameModal from './GameModal.svelte';
    import { Button } from 'shared-ui';
    import { formatCredits } from '#lib/utils/formatUtils.js';
    import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
    import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
    import TokenIcon from '../board/TokenIcon.svelte';

    let {
        isOpen = false,
        propertyName = '',
        rent = 0,
        canAfford = true,
        ownerSlot,
        ownerName,
        gameState,
        propertyId,
        onpay
    }: {
        isOpen?: boolean;
        propertyName?: string;
        rent?: number;
        canAfford?: boolean;
        ownerSlot?: number;
        ownerName?: string;
        gameState?: GalactopolyGameStateData | null;
        propertyId?: number;
        onpay?: () => void;
    } = $props();

    function handlePay() {
        onpay?.();
    }

    // Get owner player to access token
    const ownerPlayer = $derived.by(() => {
        if (ownerSlot === undefined || !gameState) return null;
        return gameState.players.find(p => p.slotIndex === ownerSlot);
    });

    // Check if property is mortgaged
    const isMortgaged = $derived.by(() => {
        if (propertyId === undefined || !gameState) return false;
        const state = GalactopolyGameState.fromJSON(gameState);
        return state.isPropertyMortgaged(propertyId);
    });

    // Determine if we should show the mortgaged message
    const showMortgagedMessage = $derived(rent === 0 && isMortgaged);
</script>

<GameModal {isOpen} title="Pay Rent" showCloseButton={false} customClass="pay-tax-modal" onclose={() => {}}>
    <div class="pay-rent-content">
        <p>
            You landed on <strong>{propertyName}</strong>
            {#if ownerPlayer && ownerName}
                {' '}owned by{' '}
                <span class="owner-info">
                    <TokenIcon token={ownerPlayer.token} slotIndex={ownerPlayer.slotIndex} size="1em" />
                    <strong>{ownerName}</strong>
                </span>
            {/if}
        </p>
        {#if showMortgagedMessage}
            <p>Tax: <strong>It's mortgaged, so you owe nothing.</strong></p>
        {:else}
            <p>Tax: <strong>{formatCredits(rent)} credits</strong></p>
        {/if}
    </div>

    {#snippet footer()}
        <Button variant="primary" onclick={handlePay}>
            {showMortgagedMessage ? 'OK' : 'Pay'}
        </Button>
    {/snippet}
</GameModal>

<style>
    .pay-rent-content {
        padding: 1rem 0;
    }

    .owner-info {
        display: inline-flex;
        align-items: center;
        gap: 0.375rem;
        vertical-align: middle;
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
