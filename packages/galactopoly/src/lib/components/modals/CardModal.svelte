<script lang="ts">
    import { createEventDispatcher } from 'svelte';
    import { Modal } from 'shared-ui';
    import { Button } from 'shared-ui';
    import type { Card } from '$lib/game/entities/gameTypes';
    import { getBoardSpaceAtPosition } from '$lib/game/constants/boardLayout';

    const dispatch = createEventDispatcher();

    let { isOpen = false, card = null }: {
        isOpen?: boolean;
        card?: Card | null;
    } = $props();

    function handleAcknowledge() {
        dispatch('acknowledge');
    }

    const cardTypeLabel = $derived(card?.type === 'random-events' ? 'Random Events' : 'Social Administration');
    const cardTypeColor = $derived(card?.type === 'random-events' ? '#e88171' : '#d4a574');
    
    // Get space name for move actions
    const targetSpaceName = $derived(() => {
        if (card?.action.type === 'move' && card.action.targetSpace !== undefined) {
            const space = getBoardSpaceAtPosition(card.action.targetSpace);
            return space?.name || `position ${card.action.targetSpace}`;
        }
        return null;
    });
    
    const buttonText = $derived(() => {
        if (card?.action.type === 'move' && card.action.targetSpace !== undefined && targetSpaceName) {
            return `Move to ${targetSpaceName}`;
        }
        return 'OK';
    });
</script>

<Modal {isOpen} title={cardTypeLabel} onclose={() => {}}>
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
                            <span class="action-positive">+{card.action.value} credits</span>
                        {:else}
                            <span class="action-negative">{card.action.value} credits</span>
                        {/if}
                    </div>
                {:else if card.action.type === 'move' && card.action.targetSpace !== undefined}
                    <div class="card-action-info">
                        {#if targetSpaceName}
                            Move to {targetSpaceName}
                        {:else}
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
                {/if}
            </div>
        {/if}
    </div>
    
    <div slot="footer" class="modal-footer">
        <Button variant="primary" onclick={handleAcknowledge}>
            {buttonText}
        </Button>
    </div>
</Modal>

<style>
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
        color: #0f172a;
    }

    .card-body {
        padding: 0.5rem 0;
    }

    .card-description {
        margin: 0 0 1rem 0;
        color: #1e293b;
        line-height: 1.6;
        font-weight: 500;
    }

    .card-action-info {
        padding: 0.75rem;
        background-color: #f1f5f9;
        border-radius: 0.375rem;
        font-weight: 600;
        text-align: center;
    }

    .action-positive {
        color: #059669;
    }

    .action-negative {
        color: #dc2626;
    }

    .modal-footer {
        display: flex;
        gap: 1rem;
        justify-content: flex-end;
    }
</style>

