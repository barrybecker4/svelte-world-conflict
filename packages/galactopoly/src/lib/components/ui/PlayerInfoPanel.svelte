<script lang="ts">
    import type { GalactopolyGameStateData, Player } from '$lib/game/entities/gameTypes';
    import { isPropertyMortgaged } from '$lib/game/mechanics/MortgageManager';
    import { Panel, Section } from 'shared-ui';
    import { formatCredits } from '$lib/utils/formatUtils';

    let { gameState, currentPlayerSlot }: {
        gameState: GalactopolyGameStateData;
        currentPlayerSlot: number;
    } = $props();

    const currentPlayer = $derived(gameState.players.find(p => p.slotIndex === currentPlayerSlot));
    const playerCredits = $derived(gameState.playerCredits[currentPlayerSlot] || 0);
    const playerProperties = $derived(gameState.playerProperties[currentPlayerSlot] || []);
</script>

<Panel variant="glass" customClass="player-info-panel">
    <Section title="Player Info">
        {#if currentPlayer}
            <div class="player-header">
                <div class="player-name" style="color: {currentPlayer.color}">
                    {currentPlayer.name}
                </div>
                <div class="player-credits">
                    {formatCredits(playerCredits)} credits
                </div>
            </div>
            
            <div class="player-properties">
                <h3>Properties ({playerProperties.length})</h3>
                {#if playerProperties.length > 0}
                    <div class="properties-list">
                        {#each playerProperties as propId}
                            {@const property = gameState.properties.find(p => p.id === propId)}
                            {#if property}
                                <div class="property-item">
                                    {property.name}
                                    {#if isPropertyMortgaged(gameState, propId)}
                                        <span class="mortgaged">(Mortgaged)</span>
                                    {/if}
                                </div>
                            {/if}
                        {/each}
                    </div>
                {:else}
                    <p class="no-properties">No properties owned</p>
                {/if}
            </div>
        {/if}
    </Section>
</Panel>

<style>
    .player-info-panel {
        width: 300px;
        max-height: 80vh;
        overflow-y: auto;
    }

    .player-header {
        margin-bottom: 1rem;
    }

    .player-name {
        font-size: 1.25rem;
        font-weight: 600;
        margin-bottom: 0.5rem;
    }

    .player-credits {
        font-size: 1.5rem;
        font-weight: 700;
    }

    .player-properties {
        margin-top: 1rem;
    }

    .properties-list {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        margin-top: 0.5rem;
    }

    .property-item {
        padding: 0.5rem;
        background: rgba(55, 65, 81, 0.5);
        border-radius: 0.25rem;
        font-size: 0.875rem;
    }

    .mortgaged {
        color: #9ca3af;
        font-style: italic;
    }

    .no-properties {
        color: #9ca3af;
        font-style: italic;
    }
</style>

