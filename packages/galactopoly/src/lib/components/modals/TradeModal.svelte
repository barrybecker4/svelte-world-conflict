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
    import { getPropertyColorStyles } from '$lib/utils/propertyColorUtils';
    import type { PropertyColor } from '$lib/utils/propertyColorUtils';
    import { MOVEMENT_ORDER } from '$lib/game/constants/movementOrder';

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

    // Log prop values on component render (in effect to capture current values)
    $effect(() => {
        console.log('[TradeModal] Component rendering - isOpen:', isOpen, 'selectedRecipientSlot:', selectedRecipientSlot);
    });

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

    // Compute the correct slot for the left panel based on mode
    const leftPanelSlot = $derived.by(() => {
        if (mode === 'view') {
            // In view mode, we're the recipient, so left panel shows initiator's properties
            return tradeOffer?.initiatorSlot ?? null;
        } else if (mode === 'view-initiator') {
            // In view-initiator mode, we're the initiator, so left panel shows our properties
            return playerSlotIndex;
        } else {
            // In create mode, left panel shows our properties
            return playerSlotIndex;
        }
    });

    // Compute the correct slot for the right panel based on mode
    const rightPanelSlot = $derived.by(() => {
        if (mode === 'view') {
            // In view mode, we're the recipient, so right panel shows our properties
            return playerSlotIndex;
        } else if (mode === 'view-initiator') {
            // In view-initiator mode, we're the initiator, so right panel shows recipient's properties
            return tradeOffer?.recipientSlot ?? null;
        } else {
            // In create mode, right panel shows selected recipient's properties
            // Use selectedRecipient state variable (set when user selects) or selectedRecipientSlot prop
            return selectedRecipient ?? selectedRecipientSlot;
        }
    });

    const initiatorPlayer = $derived.by(() => {
        if (leftPanelSlot === null || !gameState) return null;
        return gameState.players.find(p => p.slotIndex === leftPanelSlot) || null;
    });

    const recipientPlayer = $derived.by(() => {
        if (rightPanelSlot === null || !gameState) return null;
        return gameState.players.find(p => p.slotIndex === rightPanelSlot) || null;
    });

    // Track if we're in negotiate mode (editing a trade offer)
    let isNegotiating = $state(false);

    // Get properties to display for each player
    // In view mode: only show properties that are part of the trade (unless negotiating)
    // In create mode or negotiate mode: show all tradable properties
    const initiatorProperties = $derived.by(() => {
        if (!gameState || leftPanelSlot === null) return [];
        
        // In view mode (not negotiating), only show the properties that are part of the trade
        if ((mode === 'view' || mode === 'view-initiator') && !isNegotiating) {
            return sortPropertiesByPosition(selectedInitiatorProperties);
        }
        
        // In create mode or negotiate mode, show all tradable properties
        const state = GalactopolyGameState.fromJSON(gameState);
        const owned = state.getPlayerProperties(leftPanelSlot);
        const filtered = owned.filter(propId => {
            // Exclude mortgaged
            if (state.isPropertyMortgaged(propId)) return false;
            // Exclude properties with buildings
            const { colonies, cities } = state.getBuildingCount(propId);
            if (colonies > 0 || cities > 0) return false;
            return true;
        });
        return sortPropertiesByPosition(filtered);
    });

    const recipientProperties = $derived.by(() => {
        if (!gameState || rightPanelSlot === null) return [];
        
        // In view mode (not negotiating), only show the properties that are part of the trade
        if ((mode === 'view' || mode === 'view-initiator') && !isNegotiating) {
            return sortPropertiesByPosition(selectedRecipientProperties);
        }
        
        // In create mode or negotiate mode, show all tradable properties
        const state = GalactopolyGameState.fromJSON(gameState);
        const owned = state.getPlayerProperties(rightPanelSlot);
        const filtered = owned.filter(propId => {
            // Exclude mortgaged
            if (state.isPropertyMortgaged(propId)) return false;
            // Exclude properties with buildings
            const { colonies, cities } = state.getBuildingCount(propId);
            if (colonies > 0 || cities > 0) return false;
            return true;
        });
        return sortPropertiesByPosition(filtered);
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

    // Get property color for styling
    function getPropertyColor(propertyId: number): PropertyColor {
        const property = getPropertyByAnyType(propertyId);
        if (!property) return 'light-blue';
        if (property.type === 'spaceport') return 'spaceport';
        if (property.type === 'utility') return 'utility';
        return (property as any).color || 'light-blue';
    }

    // Get property position for sorting (clockwise from Hyperwarp)
    function getPropertySortOrder(propertyId: number): number {
        const property = getPropertyByAnyType(propertyId);
        if (!property || !property.position) return 999; // Put properties without position at the end
        const logicalPos = MOVEMENT_ORDER.indexOf(property.position);
        return logicalPos === -1 ? 999 : logicalPos;
    }

    // Sort properties by board position (clockwise from Hyperwarp)
    function sortPropertiesByPosition(propertyIds: number[]): number[] {
        return [...propertyIds].sort((a, b) => {
            return getPropertySortOrder(a) - getPropertySortOrder(b);
        });
    }

    // Trade state
    let selectedInitiatorProperties = $state<number[]>([]);
    let selectedRecipientProperties = $state<number[]>([]);
    let initiatorMoney = $state(0);
    let recipientMoney = $state(0);
    let selectedRecipient = $state<number | null>(null);

    // Track when modal was last opened to only reset once per opening
    let lastOpenTime = $state(0);
    let wasOpen = $state(false);

    // Log state after initialization (in effect to capture current values)
    $effect(() => {
        console.log('[TradeModal] State initialized - selectedRecipient:', selectedRecipient);
    });

    // Initialize/reset state when modal opens (only on transition from closed to open)
    $effect(() => {
        if (isOpen && !wasOpen) {
            // Modal just opened - reset state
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
                    isNegotiating = false;
                    console.log('[TradeModal] Reset selectedRecipient to:', selectedRecipient);
                }
                
                // Reset negotiate mode when modal opens
                isNegotiating = false;
            } else {
                console.log('[TradeModal] Effect ran but skipped (too soon)');
            }
        }
        // Track open state
        wasOpen = isOpen;
    });

    // Get max money for each player
    const maxInitiatorMoney = $derived(leftPanelSlot !== null && gameState ? (gameState.playerCredits[leftPanelSlot] || 0) : 0);
    const maxRecipientMoney = $derived(rightPanelSlot !== null && gameState ? (gameState.playerCredits[rightPanelSlot] || 0) : 0);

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
        console.log('[TradeModal] Condition check - mode === "create":', mode === 'create', '&& selectedRecipient === null:', selectedRecipient === null);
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
            // If not already in negotiate mode, switch to it
            if (!isNegotiating) {
                isNegotiating = true;
                return;
            }
            
            // When actually submitting the negotiation, roles swap:
            // - Old recipient becomes new initiator
            // - Old initiator becomes new recipient
            // So we need to swap the properties and money
            onnegotiate?.(tradeOffer.id, {
                newInitiatorProperties: selectedRecipientProperties, // What recipient is offering becomes new initiator's offer
                newRecipientProperties: selectedInitiatorProperties, // What initiator was offering becomes new recipient's offer
                newInitiatorMoney: recipientMoney, // Recipient's money becomes new initiator's money
                newRecipientMoney: initiatorMoney // Initiator's money becomes new recipient's money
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
        console.log('[TradeModal] REACTIVE EFFECT - Condition will show player selection:', mode === 'create' && selectedRecipient === null);
    });

    // Debug: Log when isOpen prop changes
    $effect(() => {
        console.log('[TradeModal] isOpen prop changed to:', isOpen);
    });
</script>

<Modal {isOpen} {title} onclose={handleClose} width="800px" customClass="trade-modal">
    <div class="trade-content">
        {#if mode === 'create' && selectedRecipient === null}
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
                        {#if initiatorPlayer}
                            <TokenIcon token={initiatorPlayer.token} slotIndex={initiatorPlayer.slotIndex} size="1.5rem" />
                            <span class="player-name">{initiatorPlayer.name}</span>
                        {/if}
                    </div>
                    
                    <div class="panel-content">
                        <!-- Money -->
                        <div class="section">
                            <h4>Money <span class="money-title-value">{formatCredits(initiatorMoney)}</span></h4>
                            {#if (mode === 'view' || mode === 'view-initiator') && !isNegotiating}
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
                                </div>
                            {/if}
                        </div>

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
                                        {@const propertyColor = getPropertyColor(propId)}
                                        {@const colorStyles = getPropertyColorStyles(propertyColor)}
                                        <label class="property-item" class:selected={isSelected}>
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onchange={() => toggleInitiatorProperty(propId)}
                                                disabled={(mode === 'view' || mode === 'view-initiator') && !isNegotiating}
                                            />
                                            <div class="property-icon-wrapper" style="background: {colorStyles['--property-bg-start']}; border-color: {colorStyles.borderColor};">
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

                <!-- Middle: Bidirectional Arrow -->
                <div class="trade-arrow">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <!-- Horizontal line -->
                        <line x1="4" y1="12" x2="20" y2="12" />
                        <!-- Right arrow (top) -->
                        <path d="M12 4l8 8-8 8" />
                        <!-- Left arrow (bottom) -->
                        <path d="M12 20l-8-8 8-8" />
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
                        <!-- Money -->
                        <div class="section">
                            <h4>Money <span class="money-title-value">{formatCredits(recipientMoney)}</span></h4>
                            {#if (mode === 'view' || mode === 'view-initiator') && !isNegotiating}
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
                                </div>
                            {/if}
                        </div>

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
                                        {@const propertyColor = getPropertyColor(propId)}
                                        {@const colorStyles = getPropertyColorStyles(propertyColor)}
                                        <label class="property-item" class:selected={isSelected}>
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onchange={() => toggleRecipientProperty(propId)}
                                                disabled={(mode === 'view' || mode === 'view-initiator') && !isNegotiating}
                                            />
                                            <div class="property-icon-wrapper" style="background: {colorStyles['--property-bg-start']}; border-color: {colorStyles.borderColor};">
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
            {#if isNegotiating}
                <Button variant="primary" onclick={handleNegotiate}>
                    Send Counter-Offer
                </Button>
                <Button variant="ghost" onclick={() => isNegotiating = false}>
                    Cancel
                </Button>
            {:else}
                <Button variant="primary" onclick={handleAccept}>
                    Accept
                </Button>
                <Button variant="secondary" onclick={handleNegotiate}>
                    Negotiate
                </Button>
                <Button variant="ghost" onclick={handleReject}>
                    Reject
                </Button>
            {/if}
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

