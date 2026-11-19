<script lang="ts">
    import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
    import { isPropertyMortgaged } from '#lib/game/mechanics/MortgageManager.js';
    import { getPropertyName, getPropertyColorHex } from '#lib/game/mechanics/propertyUtils.js';

    let {
        gameState,
        playerSlotIndex,
        onPropertyHover = null
    }: {
        gameState: GalactopolyGameStateData;
        playerSlotIndex: number;
        onPropertyHover?: ((propertyId: number | null) => void) | null;
    } = $props();

    const sortedPropertyIds = $derived([...(gameState.playerProperties[playerSlotIndex] || [])].sort((a, b) => a - b));
    const goojCount = $derived(gameState.getOutOfJailCards?.[playerSlotIndex] ?? 0);
</script>

<div class="owned-properties">
    <h3 class="section-label">Properties ({sortedPropertyIds.length})</h3>
    {#if sortedPropertyIds.length > 0}
        <ul class="properties-list">
            {#each sortedPropertyIds as propId (propId)}
                <li
                    class="property-item"
                    aria-label={getPropertyName(propId)}
                    onmouseenter={() => onPropertyHover?.(propId)}
                    onmouseleave={() => onPropertyHover?.(null)}
                >
                    <span
                        class="color-swatch"
                        style="background-color: {getPropertyColorHex(propId)}"
                        aria-hidden="true"
                    ></span>
                    <span class="property-label">
                        {getPropertyName(propId)}
                        {#if isPropertyMortgaged(gameState, propId)}
                            <span class="mortgaged">(Mortgaged)</span>
                        {/if}
                    </span>
                </li>
            {/each}
        </ul>
    {:else}
        <p class="no-properties">No properties owned</p>
    {/if}
    {#if goojCount > 0}
        <div class="property-item gooj-item" data-testid="get-out-of-jail-card">
            <span class="color-swatch gooj-swatch" aria-hidden="true"></span>
            <span class="property-label">
                Get Out of Interstellar Prison Free
                {#if goojCount > 1}<span class="gooj-count">×{goojCount}</span>{/if}
            </span>
        </div>
    {/if}
</div>

<style>
    .owned-properties {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        overflow: hidden;
    }

    .section-label {
        font-size: 0.75rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        margin: 0 0 0.5rem 0;
        flex-shrink: 0;
    }

    .properties-list {
        display: flex;
        flex-direction: column;
        gap: 0.375rem;
        overflow-y: auto;
        flex: 1;
        min-height: 0;
        list-style: none;
        margin: 0;
        padding: 0;
    }

    .property-item {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.5rem;
        background: rgba(55, 65, 81, 0.5);
        border-radius: 0.25rem;
        font-size: 0.875rem;
    }

    .properties-list .property-item:hover {
        background: rgba(75, 85, 99, 0.7);
    }

    .color-swatch {
        width: 0.75rem;
        height: 1rem;
        border-radius: 2px;
        flex-shrink: 0;
        border: 1px solid rgba(255, 255, 255, 0.15);
    }

    .property-label {
        min-width: 0;
    }

    .mortgaged {
        color: #9ca3af;
        font-style: italic;
    }

    .no-properties {
        color: #9ca3af;
        font-style: italic;
        font-size: 0.875rem;
        margin: 0;
    }

    .gooj-item {
        flex-shrink: 0;
        margin-top: 0.375rem;
    }

    .gooj-swatch {
        background: linear-gradient(180deg, #fbbf24 0%, #d97706 100%);
    }

    .gooj-count {
        margin-left: 0.25rem;
        color: #fbbf24;
        font-weight: 600;
    }
</style>
