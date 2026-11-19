<script lang="ts">
    import type { Player } from '#lib/game/entities/gameTypes.js';
    import { formatCredits } from '#lib/utils/formatUtils.js';
    import { getPropertyColorStyles } from '#lib/utils/propertyColorUtils.js';
    import type { PropertyColor } from '#lib/utils/propertyColorUtils.js';
    import TokenIcon from '../board/TokenIcon.svelte';
    import PropertyIcon from '../property/PropertyIcon.svelte';
    import { getPropertyByAnyType } from '#lib/game/mechanics/propertyUtils.js';

    interface Props {
        player: Player | null;
        properties: number[];
        selectedProperties: number[];
        money: number;
        maxMoney: number;
        isReadOnly: boolean;
        getPropertyName: (propertyId: number) => string;
        getPropertyColor: (propertyId: number) => PropertyColor;
        onToggleProperty: (propertyId: number) => void;
        onMoneyChange: (money: number) => void;
    }

    let {
        player,
        properties,
        selectedProperties,
        money,
        maxMoney,
        isReadOnly,
        getPropertyName,
        getPropertyColor,
        onToggleProperty,
        onMoneyChange
    }: Props = $props();
</script>

<div class="trade-panel">
    <div class="panel-header">
        {#if player}
            <TokenIcon token={player.token} slotIndex={player.slotIndex} size="1.5rem" />
            <span class="player-name">{player.name}</span>
        {/if}
    </div>

    <div class="panel-content">
        <!-- Money -->
        <div class="section">
            <h4>Money <span class="money-title-value">{formatCredits(money)}</span></h4>
            {#if isReadOnly}
                <div class="money-display">
                    {formatCredits(money)}
                </div>
            {:else}
                <div class="money-control">
                    <input
                        type="range"
                        min="0"
                        max={maxMoney}
                        value={money}
                        oninput={e => onMoneyChange(Number((e.target as HTMLInputElement).value))}
                        class="money-slider"
                    />
                </div>
            {/if}
        </div>

        <!-- Properties -->
        <div class="section">
            <h4>Properties</h4>
            {#if properties.length === 0}
                <p class="empty">No tradable properties</p>
            {:else}
                <div class="properties-list">
                    {#each properties as propId}
                        {@const isSelected = selectedProperties.includes(propId)}
                        {@const property = getPropertyByAnyType(propId)}
                        {@const propertyColor = getPropertyColor(propId)}
                        {@const colorStyles = getPropertyColorStyles(propertyColor)}
                        <label class="property-item" class:selected={isSelected}>
                            <input
                                type="checkbox"
                                checked={isSelected}
                                onchange={() => onToggleProperty(propId)}
                                disabled={isReadOnly}
                            />
                            <div
                                class="property-icon-wrapper"
                                style="background: {colorStyles[
                                    '--property-bg-start'
                                ]}; border-color: {colorStyles.borderColor};"
                            >
                                <PropertyIcon propertyId={propId} />
                            </div>
                            <span>{getPropertyName(propId)}</span>
                        </label>
                    {/each}
                </div>
            {/if}
        </div>
    </div>
</div>

<style>
    .trade-panel {
        flex: 1;
        background: rgba(30, 41, 59, 0.5);
        border: 2px solid rgba(148, 163, 184, 0.2);
        border-radius: 0.5rem;
        padding: 1rem;
        display: flex;
        flex-direction: column;
    }

    .panel-header {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 1rem;
        padding-bottom: 0.75rem;
        border-bottom: 1px solid rgba(148, 163, 184, 0.2);
    }

    .player-name {
        font-weight: 600;
        font-size: 1.1rem;
        color: #f8fafc;
    }

    .panel-content {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 1.5rem;
    }

    .section h4 {
        margin: 0 0 0.75rem 0;
        font-size: 0.9rem;
        color: #cbd5e1;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        display: flex;
        justify-content: space-between;
        align-items: center;
    }

    .money-title-value {
        font-weight: 600;
        color: #f8fafc;
        text-transform: none;
        letter-spacing: normal;
    }

    .properties-list {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        max-height: 200px;
        overflow-y: auto;
    }

    .property-item {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.375rem;
        background: rgba(15, 23, 42, 0.5);
        border: 1px solid rgba(148, 163, 184, 0.1);
        border-radius: 0.25rem;
        cursor: pointer;
        transition: all 0.2s;
    }

    .property-icon-wrapper {
        width: 1.5rem;
        height: 1.5rem;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 0.25rem;
        border: 1px solid;
        flex-shrink: 0;
        overflow: hidden;
    }

    .property-icon-wrapper :global(.property-icon) {
        width: 1.2rem;
        height: 1.2rem;
    }

    .property-icon-wrapper :global(.planet-icon) {
        font-size: 1.2rem;
        line-height: 1;
    }

    .property-icon-wrapper :global(.spaceport-icon),
    .property-icon-wrapper :global(.utility-icon) {
        width: 1.2rem;
        height: 1.2rem;
    }

    .property-item:hover {
        background: rgba(15, 23, 42, 0.7);
        border-color: rgba(148, 163, 184, 0.3);
    }

    .property-item.selected {
        background: rgba(37, 99, 235, 0.2);
        border-color: rgba(37, 99, 235, 0.5);
    }

    .property-item input[type='checkbox'] {
        cursor: pointer;
    }

    .property-item span {
        color: #e2e8f0;
        font-size: 0.9rem;
    }

    .empty {
        color: #9ca3af;
        font-style: italic;
        font-size: 0.9rem;
        margin: 0;
    }

    .money-control {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .money-slider {
        width: 100%;
        cursor: pointer;
    }

    .money-display {
        text-align: center;
        font-size: 1.2rem;
        font-weight: 600;
        color: #f8fafc;
        padding: 0.5rem;
        background: rgba(15, 23, 42, 0.5);
        border-radius: 0.25rem;
    }
</style>
