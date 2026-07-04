<script lang="ts">
    import GameModal from './GameModal.svelte';
    import { Button } from 'shared-ui';
    import type { Card } from '$lib/game/entities/gameTypes';
    import { getBoardSpaceAtPosition } from '$lib/game/constants/boardLayout';
    import { formatCredits } from '$lib/utils/formatUtils';

    let {
        isOpen = false,
        card = null,
        onacknowledge
    }: {
        isOpen?: boolean;
        card?: Card | null;
        onacknowledge?: (() => void) | null;
    } = $props();

    function handleAcknowledge() {
        onacknowledge?.();
    }

    const cardTypeLabel = $derived(card?.type === 'random-events' ? 'Random Events' : 'Social Admin');
    const cardTypeColor = $derived(card?.type === 'random-events' ? '#e88171' : '#d4a574');

    // Get space name for move actions
    const targetSpaceName = $derived.by(() => {
        if (card?.action.type === 'move' && card.action.targetSpace !== undefined) {
            const space = getBoardSpaceAtPosition(card.action.targetSpace);
            return space?.name || `position ${card.action.targetSpace}`;
        }
        if (card?.action.type === 'move' && card.action.moveToNearest === 'utility') {
            return 'nearest Utility';
        }
        if (card?.action.type === 'move' && card.action.moveToNearest === 'spaceport') {
            return 'nearest Spaceport';
        }
        return null;
    });

    const buttonText = $derived.by(() => {
        if (card?.action.type === 'money' && card.action.value && card.action.value < 0) {
            return `${formatCredits(card.action.value)} credits`;
        }
        if (card?.action.type === 'move' && targetSpaceName) {
            return `Move to ${targetSpaceName}`;
        }
        if (card?.action.type === 'jail') {
            return 'Go to Interstellar Prison';
        }
        if (card?.action.type === 'lottery' && card.action.value) {
            return `Collect ${formatCredits(card.action.value)} credits`;
        }
        return 'OK';
    });
</script>

<GameModal {isOpen} title={cardTypeLabel} onclose={() => {}} showCloseButton={false}>
    {#snippet children()}
        <div class="card-content">
            {#if card}
                <div class="card-header" style="background-color: {cardTypeColor}20; border-left: 4px solid {cardTypeColor}">
                    <h3 class="card-title">{card.title}</h3>
                </div>
                <div class="card-body">
                    <p class="card-description">{card.description}</p>
                    {#if card.action.type === 'money' && card.action.value}
                        <div class="card-action-info">
                            {#if card.action.value > 0}
                                <span class="action-positive">+{formatCredits(card.action.value)} credits</span>
                            {:else}
                                <span class="action-negative">{formatCredits(card.action.value)} credits</span>
                            {/if}
                        </div>
                    {:else if card.action.type === 'move' && (card.action.targetSpace !== undefined || card.action.moveToNearest)}
                        <div class="card-action-info">
                            {#if targetSpaceName}
                                Move to {targetSpaceName}
                            {:else if card.action.targetSpace !== undefined}
                                Move to position {card.action.targetSpace}
                            {/if}
                        </div>
                    {:else if card.action.type === 'move' && card.action.value}
                        <div class="card-action-info">
                            Move {card.action.value > 0 ? 'forward' : 'backward'} {Math.abs(card.action.value)} spaces
                        </div>
                    {:else if card.action.type === 'jail'}
                        <div class="card-action-info action-negative">
                            Go to Interstellar Prison
                        </div>
                    {:else if card.action.type === 'get-out-of-jail'}
                        <div class="card-action-info action-positive">
                            Get Out of Jail Free Card
                        </div>
                    {:else if card.action.type === 'lottery' && card.action.value}
                        <div class="card-action-info action-positive">
                            Collect {formatCredits(card.action.value)} credits
                        </div>
                    {/if}
                </div>
            {/if}
        </div>
    {/snippet}

    {#snippet footer()}
        <Button variant="primary" onclick={handleAcknowledge}>
            {buttonText}
        </Button>
    {/snippet}
</GameModal>

<style>
    :global(.modal-header-section) {
        padding: 4px 12px !important;
        min-height: auto !important;
    }

    :global(.modal-header-section .section-header) {
        margin-bottom: 0 !important;
        min-height: auto !important;
        padding: 0 !important;
    }

    :global(.modal-header-section .section-title) {
        margin: 0 !important;
        font-size: 1rem !important;
        line-height: 1.2 !important;
        padding: 4px 0 !important;
    }

    .card-content {
        padding: 1rem 0;
    }

    .card-header {
        padding: 1rem;
        border-radius: 0.5rem;
        margin-bottom: 1rem;
    }

    .card-title {
        margin: 0;
        font-size: 1.25rem;
        font-weight: 600;
        color: #f8fafc;
    }

    .card-body {
        padding: 0.5rem 0;
    }

    .card-description {
        margin: 0 0 1rem 0;
        color: #e2e8f0;
        line-height: 1.6;
        font-weight: 500;
    }

    .card-action-info {
        padding: 0.75rem;
        background-color: rgba(30, 41, 59, 0.6);
        border-radius: 0.375rem;
        font-weight: 600;
        text-align: center;
        color: #e2e8f0;
    }

    .action-positive {
        color: #059669;
    }

    .action-negative {
        color: #dc2626;
    }
</style>

