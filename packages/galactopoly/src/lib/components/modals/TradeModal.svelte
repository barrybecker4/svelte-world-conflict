<script lang="ts">
    import { Modal, Button } from 'shared-ui';
    import type { GalactopolyGameStateData, TradeOffer, Player } from '$lib/game/entities/gameTypes';
    import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
    import { getPropertyById } from '$lib/game/constants/properties';
    import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';
    import { getPropertyByAnyType } from '$lib/game/mechanics/propertyUtils';
    import TokenIcon from '../board/TokenIcon.svelte';
    import PropertyIcon from '../property/PropertyIcon.svelte';
    import { formatCredits } from '$lib/utils/formatUtils';

    interface Props {
        isOpen?: boolean;
        gameState?: GalactopolyGameStateData | null;
        playerSlotIndex: number;
        tradeOffer?: TradeOffer | null; // If provided, viewing/responding to existing trade
        selectedRecipientSlot?: number | null; // If provided, creating new trade with this player
        onclose?: () => void;
        onoffer?: (offer: {
            recipientSlot: number;
            initiatorProperties: number[];
            recipientProperties: number[];
            initiatorMoney: number;
            recipientMoney: number;
        }) => void;
        onaccept?: (tradeId: string) => void;
        onreject?: (tradeId: string) => void;
        onnegotiate?: (tradeId: string, offer: {
            newInitiatorProperties: number[];
            newRecipientProperties: number[];
            newInitiatorMoney: number;
            newRecipientMoney: number;
        }) => void;
    }

    let {
        isOpen = false,
        gameState,
        playerSlotIndex,
        tradeOffer = null,
        selectedRecipientSlot = null,
        onclose,
        onoffer,
        onaccept,
        onreject,
        onnegotiate
    }: Props = $props();

    // Log prop values on component render
    console.log('[TradeModal] Component rendering - isOpen:', isOpen, 'selectedRecipientSlot:', selectedRecipientSlot);

    // Determine mode: 'create' (new trade), 'view' (viewing existing as recipient), 'negotiate' (counter-offering)
    const mode = $derived.by(() => {
        if (tradeOffer) {
            // If we're the recipient, we can view/accept/reject/negotiate
            if (tradeOffer.recipientSlot === playerSlotIndex) {
                return 'view';
            }
            // If we're the initiator, we can only view (and maybe cancel later)
            return 'view-initiator';
        }
        return 'create';
    });

    // Get current player and available players to trade with
    const currentPlayer = $derived(gameState?.players.find(p => p.slotIndex === playerSlotIndex) || null);
    const availablePlayers = $derived.by(() => {
        if (!gameState) return [];
        return gameState.players.filter(
            p => p.slotIndex !== playerSlotIndex && 
            !(gameState.eliminatedPlayers || []).includes(p.slotIndex)
        );
    });

    // Determine recipient player
    const recipientSlot = $derived.by(() => {
        if (tradeOffer) {
            return tradeOffer.recipientSlot === playerSlotIndex ? tradeOffer.initiatorSlot : tradeOffer.recipientSlot;
        }
        return selectedRecipientSlot;
    });

    const recipientPlayer = $derived.by(() => {
        if (recipientSlot === null || !gameState) return null;
        return gameState.players.find(p => p.slotIndex === recipientSlot) || null;
    });

    // Get properties owned by each player (excluding mortgaged and with buildings)
    const initiatorProperties = $derived.by(() => {
        if (!gameState || !currentPlayer) return [];
        const state = GalactopolyGameState.fromJSON(gameState);
        const owned = state.getPlayerProperties(playerSlotIndex);
        return owned.filter(propId => {
            // Exclude mortgaged
            if (state.isPropertyMortgaged(propId)) return false;
            // Exclude properties with buildings
            const { colonies, cities } = state.getBuildingCount(propId);
            if (colonies > 0 || cities > 0) return false;
            return true;
        });
    });

    const recipientProperties = $derived.by(() => {
        if (!gameState || recipientSlot === null) return [];
        const state = GalactopolyGameState.fromJSON(gameState);
        const owned = state.getPlayerProperties(recipientSlot);
        return owned.filter(propId => {
            // Exclude mortgaged
            if (state.isPropertyMortgaged(propId)) return false;
            // Exclude properties with buildings
            const { colonies, cities } = state.getBuildingCount(propId);
            if (colonies > 0 || cities > 0) return false;
            return true;
        });
    });

    // Get property names
    function getPropertyName(propertyId: number): string {
        const property = getPropertyById(propertyId);
        if (property) return property.name;
        const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === propertyId);
        if (spaceport) return spaceport.name;
        const utility = UTILITY_PROPERTIES.find(u => u.id === propertyId);
        if (utility) return utility.name;
        return 'property';
    }

    // Trade state
    let selectedInitiatorProperties = $state<number[]>([]);
    let selectedRecipientProperties = $state<number[]>([]);
    let initiatorMoney = $state(0);
    let recipientMoney = $state(0);
    let selectedRecipient = $state<number | null>(null);

    // Track when modal was last opened to only reset once per opening
    let lastOpenTime = $state(0);

    // Log state after initialization
    console.log('[TradeModal] State initialized - selectedRecipient:', selectedRecipient);

    // Initialize/reset state when modal opens
    $effect(() => {
        if (isOpen) {
            const now = Date.now();
            // Only initialize if this is a new opening (more than 100ms since last check)
            if (now - lastOpenTime > 100) {
                console.log('[TradeModal] Effect running - initializing state. Mode:', mode, 'selectedRecipientSlot:', selectedRecipientSlot);
                lastOpenTime = now;
                
                if (tradeOffer && mode === 'view') {
                    // We're the recipient, so initiator's properties are what they're offering
                    selectedInitiatorProperties = [...tradeOffer.initiatorProperties];
                    selectedRecipientProperties = [...tradeOffer.recipientProperties];
                    initiatorMoney = tradeOffer.initiatorMoney;
                    recipientMoney = tradeOffer.recipientMoney;
                } else if (tradeOffer && mode === 'view-initiator') {
                    // We're the initiator viewing our own offer
                    selectedInitiatorProperties = [...tradeOffer.initiatorProperties];
                    selectedRecipientProperties = [...tradeOffer.recipientProperties];
                    initiatorMoney = tradeOffer.initiatorMoney;
                    recipientMoney = tradeOffer.recipientMoney;
                } else if (mode === 'create') {
                    // Reset for new trade
                    selectedInitiatorProperties = [];
                    selectedRecipientProperties = [];
                    initiatorMoney = 0;
                    recipientMoney = 0;
                    selectedRecipient = selectedRecipientSlot;
                    console.log('[TradeModal] Reset selectedRecipient to:', selectedRecipient);
                }
            } else {
                console.log('[TradeModal] Effect ran but skipped (too soon)');
            }
        }
    });

    // Get max money for each player
    const maxInitiatorMoney = $derived(gameState ? (gameState.playerCredits[playerSlotIndex] || 0) : 0);
    const maxRecipientMoney = $derived(recipientSlot !== null && gameState ? (gameState.playerCredits[recipientSlot] || 0) : 0);

    function handleClose() {
        console.log('[TradeModal] handleClose called');
        console.log('[TradeModal] onclose callback exists:', !!onclose);
        if (onclose) {
            console.log('[TradeModal] Calling onclose callback...');
            onclose();
            console.log('[TradeModal] onclose callback called');
        } else {
            console.log('[TradeModal] No onclose callback provided!');
        }
    }

    function handlePlayerSelect(playerSlotIndex: number) {
        console.log('[TradeModal] handlePlayerSelect called with:', playerSlotIndex);
        console.log('[TradeModal] Before setting - selectedRecipient is:', selectedRecipient);
        selectedRecipient = playerSlotIndex;
        console.log('[TradeModal] After setting - selectedRecipient is:', selectedRecipient);
        console.log('[TradeModal] Mode is:', mode);
        console.log('[TradeModal] Condition check - mode === "create":', mode === 'create', '&& !selectedRecipient:', !selectedRecipient);
    }

    function handleOffer() {
        if (mode === 'create' && selectedRecipient !== null) {
            onoffer?.({
                recipientSlot: selectedRecipient,
                initiatorProperties: selectedInitiatorProperties,
                recipientProperties: selectedRecipientProperties,
                initiatorMoney,
                recipientMoney
            });
        }
    }

    function handleAccept() {
        if (tradeOffer) {
            onaccept?.(tradeOffer.id);
        }
    }

    function handleReject() {
        if (tradeOffer) {
            onreject?.(tradeOffer.id);
        }
    }

    function handleNegotiate() {
        if (tradeOffer) {
            onnegotiate?.(tradeOffer.id, {
                newInitiatorProperties: selectedInitiatorProperties,
                newRecipientProperties: selectedRecipientProperties,
                newInitiatorMoney: initiatorMoney,
                newRecipientMoney: recipientMoney
            });
        }
    }

    function toggleInitiatorProperty(propertyId: number) {
        const index = selectedInitiatorProperties.indexOf(propertyId);
        if (index >= 0) {
            selectedInitiatorProperties = selectedInitiatorProperties.filter(id => id !== propertyId);
        } else {
            selectedInitiatorProperties = [...selectedInitiatorProperties, propertyId];
        }
    }

    function toggleRecipientProperty(propertyId: number) {
        const index = selectedRecipientProperties.indexOf(propertyId);
        if (index >= 0) {
            selectedRecipientProperties = selectedRecipientProperties.filter(id => id !== propertyId);
        } else {
            selectedRecipientProperties = [...selectedRecipientProperties, propertyId];
        }
    }

    const canOffer = $derived.by(() => {
        if (mode !== 'create') return false;
        if (selectedRecipient === null) return false;
        // Must have at least one property or money from each side
        return (selectedInitiatorProperties.length > 0 || initiatorMoney > 0) &&
               (selectedRecipientProperties.length > 0 || recipientMoney > 0);
    });

    const title = $derived.by(() => {
        if (mode === 'view') return 'View trade';
        if (mode === 'view-initiator') return 'Your trade offer';
        return 'Create trade';
    });

    // Debug: Log when selectedRecipient changes
    $effect(() => {
        console.log('[TradeModal] REACTIVE EFFECT - selectedRecipient is now:', selectedRecipient, 'Mode:', mode);
        console.log('[TradeModal] REACTIVE EFFECT - Condition will show player selection:', mode === 'create' && !selectedRecipient);
    });

    // Debug: Log when isOpen prop changes
    $effect(() => {
        console.log('[TradeModal] isOpen prop changed to:', isOpen);
    });
</script>

<Modal {isOpen} {title} onclose={handleClose} width="800px" customClass="trade-modal">
    <div class="trade-content">
        {#if mode === 'create' && !selectedRecipient}
            <!-- Player selection -->
            <div class="player-selection">
                <p class="instruction">Select a player to trade with:</p>
                <div class="players-grid">
                    {#each availablePlayers as player}
                        <button
                            class="player-select-button"
                            onclick={(e) => {
                                e.stopPropagation();
                                handlePlayerSelect(player.slotIndex);
                            }}
                            type="button"
                        >
                            <TokenIcon token={player.token} slotIndex={player.slotIndex} size="2rem" />
                            <span>{player.name}</span>
                        </button>
                    {/each}
                </div>
            </div>
        {:else}
            <!-- Two-panel trade view -->
            <div class="trade-panels">
                <!-- Left panel: Initiator (current player in create mode, or initiator in view mode) -->
                <div class="trade-panel initiator-panel">
                    <div class="panel-header">
                        {#if currentPlayer}
                            <TokenIcon token={currentPlayer.token} slotIndex={currentPlayer.slotIndex} size="1.5rem" />
                            <span class="player-name">{currentPlayer.name}</span>
                        {/if}
                    </div>
                    
                    <div class="panel-content">
                        <!-- Properties -->
                        <div class="section">
                            <h4>Properties</h4>
                            {#if initiatorProperties.length === 0}
                                <p class="empty">No tradable properties</p>
                            {:else}
                                <div class="properties-list">
                                    {#each initiatorProperties as propId}
                                        {@const isSelected = selectedInitiatorProperties.includes(propId)}
                                        {@const property = getPropertyByAnyType(propId)}
                                        <label class="property-item" class:selected={isSelected}>
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onchange={() => toggleInitiatorProperty(propId)}
                                                disabled={mode === 'view' || mode === 'view-initiator'}
                                            />
                                            <PropertyIcon propertyId={propId} />
                                            <span>{getPropertyName(propId)}</span>
                                        </label>
                                    {/each}
                                </div>
                            {/if}
                        </div>

                        <!-- Money -->
                        <div class="section">
                            <h4>Money</h4>
                            {#if mode === 'view' || mode === 'view-initiator'}
                                <div class="money-display">
                                    {formatCredits(initiatorMoney)}
                                </div>
                            {:else}
                                <div class="money-control">
                                    <input
                                        type="range"
                                        min="0"
                                        max={maxInitiatorMoney}
                                        bind:value={initiatorMoney}
                                        class="money-slider"
                                    />
                                    <div class="money-value">{formatCredits(initiatorMoney)}</div>
                                </div>
                            {/if}
                        </div>
                    </div>
                </div>

                <!-- Middle: Arrow -->
                <div class="trade-arrow">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M5 12h14M12 5l7 7-7 7" />
                    </svg>
                </div>

                <!-- Right panel: Recipient -->
                <div class="trade-panel recipient-panel">
                    <div class="panel-header">
                        {#if recipientPlayer}
                            <TokenIcon token={recipientPlayer.token} slotIndex={recipientPlayer.slotIndex} size="1.5rem" />
                            <span class="player-name">{recipientPlayer.name}</span>
                        {/if}
                    </div>
                    
                    <div class="panel-content">
                        <!-- Properties -->
                        <div class="section">
                            <h4>Properties</h4>
                            {#if recipientProperties.length === 0}
                                <p class="empty">No tradable properties</p>
                            {:else}
                                <div class="properties-list">
                                    {#each recipientProperties as propId}
                                        {@const isSelected = selectedRecipientProperties.includes(propId)}
                                        {@const property = getPropertyByAnyType(propId)}
                                        <label class="property-item" class:selected={isSelected}>
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onchange={() => toggleRecipientProperty(propId)}
                                                disabled={mode === 'view' || mode === 'view-initiator'}
                                            />
                                            <PropertyIcon propertyId={propId} />
                                            <span>{getPropertyName(propId)}</span>
                                        </label>
                                    {/each}
                                </div>
                            {/if}
                        </div>

                        <!-- Money -->
                        <div class="section">
                            <h4>Money</h4>
                            {#if mode === 'view' || mode === 'view-initiator'}
                                <div class="money-display">
                                    {formatCredits(recipientMoney)}
                                </div>
                            {:else}
                                <div class="money-control">
                                    <input
                                        type="range"
                                        min="0"
                                        max={maxRecipientMoney}
                                        bind:value={recipientMoney}
                                        class="money-slider"
                                    />
                                    <div class="money-value">{formatCredits(recipientMoney)}</div>
                                </div>
                            {/if}
                        </div>
                    </div>
                </div>
            </div>
        {/if}
    </div>

    {#snippet footer()}
        {#if mode === 'create' && selectedRecipient !== null}
            <Button variant="primary" onclick={handleOffer} disabled={!canOffer}>
                Offer
            </Button>
            <Button variant="ghost" onclick={handleClose}>
                Cancel
            </Button>
        {:else if mode === 'view'}
            <Button variant="primary" onclick={handleAccept}>
                Accept
            </Button>
            <Button variant="secondary" onclick={handleNegotiate}>
                Negotiate
            </Button>
            <Button variant="ghost" onclick={handleReject}>
                Reject
            </Button>
        {:else if mode === 'view-initiator'}
            <Button variant="ghost" onclick={handleClose}>
                Close
            </Button>
        {/if}
    {/snippet}
</Modal>

<style>
    .trade-content {
        padding: 1.5rem;
        min-height: 400px;
    }

    .player-selection {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1.5rem;
    }

    .instruction {
        font-size: 1.1rem;
        color: #e2e8f0;
        margin: 0;
    }

    .players-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 1rem;
        width: 100%;
        max-width: 600px;
    }

    .player-select-button {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
        padding: 1rem;
        background: rgba(55, 65, 81, 0.5);
        border: 2px solid rgba(148, 163, 184, 0.3);
        border-radius: 0.5rem;
        color: #e2e8f0;
        cursor: pointer;
        transition: all 0.2s;
    }

    .player-select-button:hover {
        background: rgba(55, 65, 81, 0.7);
        border-color: rgba(148, 163, 184, 0.5);
        transform: translateY(-2px);
    }

    .trade-panels {
        display: flex;
        gap: 1rem;
        align-items: stretch;
    }

    .trade-panel {
        flex: 1;
        background: rgba(30, 41, 59, 0.5);
        border: 2px solid rgba(148, 163, 184, 0.2);
        border-radius: 0.5rem;
        padding: 1rem;
        display: flex;
        flex-direction: column;
    }

    .initiator-panel {
        border-color: rgba(37, 99, 235, 0.4);
    }

    .recipient-panel {
        border-color: rgba(34, 197, 94, 0.4);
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
        gap: 0.75rem;
        padding: 0.5rem;
        background: rgba(15, 23, 42, 0.5);
        border: 1px solid rgba(148, 163, 184, 0.1);
        border-radius: 0.25rem;
        cursor: pointer;
        transition: all 0.2s;
    }

    .property-item:hover {
        background: rgba(15, 23, 42, 0.7);
        border-color: rgba(148, 163, 184, 0.3);
    }

    .property-item.selected {
        background: rgba(37, 99, 235, 0.2);
        border-color: rgba(37, 99, 235, 0.5);
    }

    .property-item input[type="checkbox"] {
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

    .money-value {
        text-align: center;
        font-size: 1.1rem;
        font-weight: 600;
        color: #f8fafc;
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

    .trade-arrow {
        display: flex;
        align-items: center;
        justify-content: center;
        color: #94a3b8;
        width: 48px;
        flex-shrink: 0;
    }

    .trade-arrow svg {
        width: 100%;
        height: 100%;
    }
</style>

