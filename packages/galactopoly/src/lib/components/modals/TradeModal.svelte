<script lang="ts">
    import { Button } from 'shared-ui';
    import GameModal from './GameModal.svelte';
    import type { GalactopolyGameStateData, TradeOffer, Player } from '#lib/game/entities/gameTypes.js';
    import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
    import { getPropertyById } from '#lib/game/constants/properties.js';
    import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '#lib/game/constants/boardLayout.js';
    import { getPropertyByAnyType, getTradableProperties } from '#lib/game/mechanics/propertyUtils.js';
    import { formatCredits } from '#lib/utils/formatUtils.js';
    import type { PropertyColor } from '#lib/utils/propertyColorUtils.js';
    import { MOVEMENT_ORDER } from '#lib/game/constants/movementOrder.js';
    import TradePlayerSelection from './TradePlayerSelection.svelte';
    import TradePanel from './TradePanel.svelte';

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
        onaccept?: (tradeId: string) => void | Promise<void>;
        onreject?: (tradeId: string) => void | Promise<void>;
        onnegotiate?: (
            tradeId: string,
            offer: {
                newInitiatorProperties: number[];
                newRecipientProperties: number[];
                newInitiatorMoney: number;
                newRecipientMoney: number;
            }
        ) => void;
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

    // Determine mode: 'create' (new trade), 'view' (viewing existing as recipient), 'negotiate' (counter-offering)
    const mode = $derived.by(() => {
        if (tradeOffer) {
            // If we're the recipient, we can view/accept/reject/negotiate
            if (Number(tradeOffer.recipientSlot) === Number(playerSlotIndex)) {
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
            p => p.slotIndex !== playerSlotIndex && !(gameState.eliminatedPlayers || []).includes(p.slotIndex)
        );
    });

    // Determine recipient player
    const recipientSlot = $derived.by(() => {
        if (tradeOffer) {
            return Number(tradeOffer.recipientSlot) === Number(playerSlotIndex)
                ? tradeOffer.initiatorSlot
                : tradeOffer.recipientSlot;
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
        return sortPropertiesByPosition(getTradableProperties(gameState, leftPanelSlot));
    });

    const recipientProperties = $derived.by(() => {
        if (!gameState || rightPanelSlot === null) return [];

        // In view mode (not negotiating), only show the properties that are part of the trade
        if ((mode === 'view' || mode === 'view-initiator') && !isNegotiating) {
            return sortPropertiesByPosition(selectedRecipientProperties);
        }

        // In create mode or negotiate mode, show all tradable properties
        return sortPropertiesByPosition(getTradableProperties(gameState, rightPanelSlot));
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
    let isNegotiating = $state(false);
    let isSubmitting = $state(false);
    let lastTradeOfferId = $state<string | null>(null);
    let wasOpen = $state(false);

    // Initialize/reset state when modal opens or trade offer changes
    $effect(() => {
        // Reset selectedRecipient when modal closes
        if (!isOpen && wasOpen) {
            selectedRecipient = null;
            isSubmitting = false;
        }
        const previouslyOpen = wasOpen;
        wasOpen = isOpen;

        if (!isOpen) {
            return;
        }

        const currentTradeOfferId = tradeOffer?.id ?? null;
        const modalJustOpened = !previouslyOpen && isOpen;

        // Reset if this is a new trade offer or modal just opened
        if (currentTradeOfferId !== lastTradeOfferId || modalJustOpened) {
            lastTradeOfferId = currentTradeOfferId;
            isNegotiating = false;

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
            }
        }
    });

    // Get max money for each player
    const maxInitiatorMoney = $derived(
        leftPanelSlot !== null && gameState ? gameState.playerCredits[leftPanelSlot] || 0 : 0
    );
    const maxRecipientMoney = $derived(
        rightPanelSlot !== null && gameState ? gameState.playerCredits[rightPanelSlot] || 0 : 0
    );

    function handleClose() {
        if (onclose) {
            onclose();
        }
    }

    function handlePlayerSelect(playerSlotIndex: number) {
        selectedRecipient = playerSlotIndex;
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

    async function handleAccept() {
        if (!tradeOffer || isSubmitting) return;
        isSubmitting = true;
        try {
            await onaccept?.(tradeOffer.id);
        } finally {
            isSubmitting = false;
        }
    }

    async function handleReject() {
        if (!tradeOffer || isSubmitting) return;
        isSubmitting = true;
        try {
            await onreject?.(tradeOffer.id);
        } finally {
            isSubmitting = false;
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
        return (
            (selectedInitiatorProperties.length > 0 || initiatorMoney > 0) &&
            (selectedRecipientProperties.length > 0 || recipientMoney > 0)
        );
    });

    const title = $derived.by(() => {
        if (mode === 'view') return 'View trade';
        if (mode === 'view-initiator') return 'Your trade offer';
        return 'Create trade';
    });
</script>

<GameModal {isOpen} {title} onclose={handleClose} width="800px" customClass="trade-modal">
    <div class="trade-content">
        {#if mode === 'create' && selectedRecipient === null}
            <TradePlayerSelection {availablePlayers} onPlayerSelect={handlePlayerSelect} />
        {:else}
            <!-- Two-panel trade view -->
            <div class="trade-panels">
                <!-- Left panel: Initiator -->
                <TradePanel
                    player={initiatorPlayer}
                    properties={initiatorProperties}
                    selectedProperties={selectedInitiatorProperties}
                    money={initiatorMoney}
                    maxMoney={maxInitiatorMoney}
                    isReadOnly={(mode === 'view' || mode === 'view-initiator') && !isNegotiating}
                    {getPropertyName}
                    {getPropertyColor}
                    onToggleProperty={toggleInitiatorProperty}
                    onMoneyChange={money => {
                        initiatorMoney = money;
                    }}
                />

                <!-- Middle: Bidirectional Arrow -->
                <div class="trade-arrow">
                    <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                    >
                        <!-- Horizontal line -->
                        <line x1="4" y1="12" x2="20" y2="12" />
                        <!-- Right arrow (top) -->
                        <path d="M12 4l8 8-8 8" />
                        <!-- Left arrow (bottom) -->
                        <path d="M12 20l-8-8 8-8" />
                    </svg>
                </div>

                <!-- Right panel: Recipient -->
                <TradePanel
                    player={recipientPlayer}
                    properties={recipientProperties}
                    selectedProperties={selectedRecipientProperties}
                    money={recipientMoney}
                    maxMoney={maxRecipientMoney}
                    isReadOnly={(mode === 'view' || mode === 'view-initiator') && !isNegotiating}
                    {getPropertyName}
                    {getPropertyColor}
                    onToggleProperty={toggleRecipientProperty}
                    onMoneyChange={money => {
                        recipientMoney = money;
                    }}
                />
            </div>
        {/if}
    </div>

    {#snippet footer()}
        {#if mode === 'create' && selectedRecipient !== null}
            <Button variant="primary" onclick={handleOffer} disabled={!canOffer}>Offer</Button>
            <Button variant="ghost" onclick={handleClose}>Cancel</Button>
        {:else if mode === 'view'}
            {#if isNegotiating}
                <Button variant="primary" onclick={handleNegotiate}>Send Counter-Offer</Button>
                <Button variant="ghost" onclick={() => (isNegotiating = false)}>Cancel</Button>
            {:else}
                <Button variant="primary" onclick={handleAccept} disabled={isSubmitting}>
                    {isSubmitting ? 'Accepting...' : 'Accept'}
                </Button>
                <Button variant="secondary" onclick={handleNegotiate} disabled={isSubmitting}>Negotiate</Button>
                <Button variant="ghost" onclick={handleReject} disabled={isSubmitting}>Reject</Button>
            {/if}
        {:else if mode === 'view-initiator'}
            <Button variant="ghost" onclick={handleClose}>Close</Button>
        {/if}
    {/snippet}
</GameModal>

<style>
    .trade-content {
        padding: 1.5rem;
        min-height: 400px;
    }

    .trade-panels {
        display: flex;
        gap: 1rem;
        align-items: stretch;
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
