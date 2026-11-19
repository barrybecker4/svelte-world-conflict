<script lang="ts">
    import GameModal from './GameModal.svelte';
    import { Button } from 'shared-ui';
    import { getPropertyById } from '#lib/game/constants/properties.js';
    import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '#lib/game/constants/boardLayout.js';
    import PropertyIcon from '#lib/components/property/PropertyIcon.svelte';
    import { formatCredits } from '#lib/utils/formatUtils.js';

    interface Props {
        isOpen?: boolean;
        propertyName?: string;
        propertyPrice?: number;
        propertyId?: number;
        canAfford?: boolean;
        onbuy?: () => void | Promise<void>;
        ondecline?: () => void | Promise<void>;
    }

    let {
        isOpen = false,
        propertyName = '',
        propertyPrice = 0,
        propertyId,
        canAfford = true,
        onbuy,
        ondecline
    }: Props = $props();

    let isSubmitting = $state(false);
    let wasOpen = $state(false);

    $effect(() => {
        if (!isOpen && wasOpen) {
            isSubmitting = false;
        }
        wasOpen = isOpen;
    });

    async function handleBuy() {
        if (isSubmitting || !canAfford) return;
        isSubmitting = true;
        try {
            await onbuy?.();
        } finally {
            isSubmitting = false;
        }
    }

    async function handleDecline() {
        if (isSubmitting) return;
        isSubmitting = true;
        try {
            await ondecline?.();
        } finally {
            isSubmitting = false;
        }
    }

    // Get property details for styling
    const property = $derived(propertyId ? getPropertyById(propertyId) : null);
    const isSpaceport = $derived(propertyId ? SPACEPORT_PROPERTIES.some(sp => sp.id === propertyId) : false);
    const isUtility = $derived(propertyId ? UTILITY_PROPERTIES.some(u => u.id === propertyId) : false);
    const propertyColor = $derived(property?.color || 'light-blue');
</script>

<GameModal {isOpen} title="Buy Property" showCloseButton={false} onclose={handleDecline} width="500px">
    <div class="buy-property-content">
        {#if propertyId}
            <div
                class="property-image"
                class:property-brown={propertyColor === 'brown'}
                class:property-light-blue={propertyColor === 'light-blue'}
                class:property-purple={propertyColor === 'purple'}
                class:property-orange={propertyColor === 'orange'}
                class:property-red={propertyColor === 'red'}
                class:property-yellow={propertyColor === 'yellow'}
                class:property-green={propertyColor === 'green'}
                class:property-blue={propertyColor === 'blue'}
                class:spaceport={isSpaceport}
                class:utility={isUtility}
            >
                <PropertyIcon {propertyId} />
            </div>
        {/if}
        <div class="property-info">
            <p class="landing-message">You landed on <strong>{propertyName}</strong></p>
            <p class="price-message">Price: <strong>{formatCredits(propertyPrice)} credits</strong></p>

            {#if !canAfford}
                <p class="error">Insufficient credits!</p>
            {/if}
        </div>
    </div>

    {#snippet footer()}
        <Button variant="primary" onclick={handleBuy} disabled={!canAfford || isSubmitting}>
            {isSubmitting ? 'Buying...' : 'Buy'}
        </Button>
        <Button variant="ghost" onclick={handleDecline} disabled={isSubmitting}>Decline</Button>
    {/snippet}
</GameModal>

<style>
    .buy-property-content {
        padding: 1rem 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1.5rem;
    }

    .property-image {
        width: 120px;
        height: 120px;
        border-radius: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 2px solid;
        background: linear-gradient(
            135deg,
            var(--property-bg-start, rgba(59, 130, 246, 0.3)),
            var(--property-bg-end, rgba(59, 130, 246, 0.1))
        );
    }

    .property-image.property-brown {
        --property-bg-start: rgba(139, 69, 19, 0.3);
        --property-bg-end: rgba(139, 69, 19, 0.1);
        border-color: #8b4513;
    }

    .property-image.property-light-blue {
        --property-bg-start: rgba(135, 206, 235, 0.3);
        --property-bg-end: rgba(135, 206, 235, 0.1);
        border-color: #87ceeb;
    }

    .property-image.property-purple {
        --property-bg-start: rgba(147, 112, 219, 0.3);
        --property-bg-end: rgba(147, 112, 219, 0.1);
        border-color: #9370db;
    }

    .property-image.property-orange {
        --property-bg-start: rgba(255, 140, 0, 0.3);
        --property-bg-end: rgba(255, 140, 0, 0.1);
        border-color: #ff8c00;
    }

    .property-image.property-red {
        --property-bg-start: rgba(220, 20, 60, 0.3);
        --property-bg-end: rgba(220, 20, 60, 0.1);
        border-color: #dc143c;
    }

    .property-image.property-yellow {
        --property-bg-start: rgba(255, 215, 0, 0.3);
        --property-bg-end: rgba(255, 215, 0, 0.1);
        border-color: #ffd700;
    }

    .property-image.property-green {
        --property-bg-start: rgba(34, 139, 34, 0.3);
        --property-bg-end: rgba(34, 139, 34, 0.1);
        border-color: #228b22;
    }

    .property-image.property-blue {
        --property-bg-start: rgba(65, 105, 225, 0.3);
        --property-bg-end: rgba(65, 105, 225, 0.1);
        border-color: #4169e1;
    }

    .property-image.spaceport {
        --property-bg-start: rgba(34, 197, 94, 0.3);
        --property-bg-end: rgba(34, 197, 94, 0.1);
        border-color: #22c55e;
    }

    .property-image.utility {
        --property-bg-start: rgba(251, 191, 36, 0.3);
        --property-bg-end: rgba(251, 191, 36, 0.1);
        border-color: #fbbf24;
    }

    .property-info {
        text-align: center;
        width: 100%;
    }

    .landing-message {
        font-size: 1.1rem;
        margin-bottom: 0.75rem;
        color: #f8fafc;
    }

    .price-message {
        font-size: 1rem;
        margin-bottom: 0.5rem;
        color: #cbd5e1;
    }

    .error {
        color: #ef4444;
        font-weight: 600;
        margin-top: 0.5rem;
    }
</style>
