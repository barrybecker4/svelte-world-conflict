<script lang="ts">
    import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
    import type { LandingAction } from '#lib/game/mechanics/LandingHandler.js';
    import type { TradeOffer } from '#lib/game/entities/gameTypes.js';
    import type { AuctionState } from '#lib/game/entities/gameTypes.js';
    import BuyPropertyModal from './modals/BuyPropertyModal.svelte';
    import PayRentModal from './modals/PayRentModal.svelte';
    import CardModal from './modals/CardModal.svelte';
    import PropertyDialog from './modals/PropertyDialog.svelte';
    import TradeModal from './modals/TradeModal.svelte';
    import VictoryModal from './modals/VictoryModal.svelte';
    import AuctionModal from './modals/AuctionModal.svelte';
    import EliminationDialog from './modals/EliminationDialog.svelte';
    import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
    import type { Player } from '#lib/game/entities/gameTypes.js';

    interface Props {
        // Modal states
        showBuyPropertyModal: boolean;
        showPayRentModal: boolean;
        showCardModal: boolean;
        currentCard: any;
        propertyDialogState: {
            isOpen: boolean;
            propertyId: number | undefined;
        };
        tradeModalState: {
            isOpen: boolean;
            tradeOffer: TradeOffer | null;
            selectedRecipientSlot: number | null;
            mode: 'create' | 'view';
        };
        showVictoryModal: boolean;
        showAuctionModal: boolean;
        showEliminationDialog: boolean;
        eliminatedPlayer: Player | null;
        bankruptcyMessage?: string | null;

        // Game state
        gameState: GalactopolyGameStateData | null;
        playerSlotIndex: number;

        // Landing action
        pendingLandingAction: LandingAction | null;

        // Derived values
        canAffordProperty: boolean;
        canAffordRent: boolean;
        activeAuction: AuctionState | null;

        // Handlers
        onBuyProperty: () => Promise<void>;
        onDeclineBuy: () => Promise<void>;
        onPayRent: () => Promise<void>;
        onCardAcknowledge: () => Promise<void>;
        onPropertyDialogClose: () => void;
        onPropertyMortgage: (propertyId: number) => Promise<void>;
        onPropertyUnmortgage: (propertyId: number) => Promise<void>;
        onPropertyBuildColony: (propertyId: number) => Promise<void>;
        onPropertyBuildCity: (propertyId: number) => Promise<void>;
        onPropertySellBuilding: (propertyId: number) => Promise<void>;
        onPropertySell: (propertyId: number) => Promise<void>;
        onTradeClose: () => void;
        onTradeOffer: (offer: {
            recipientSlot: number;
            initiatorProperties: number[];
            recipientProperties: number[];
            initiatorMoney: number;
            recipientMoney: number;
        }) => Promise<void>;
        onTradeAccept: (tradeId: string) => Promise<void>;
        onTradeReject: (tradeId: string) => Promise<void>;
        onTradeNegotiate: (
            tradeId: string,
            offer: {
                newInitiatorProperties: number[];
                newRecipientProperties: number[];
                newInitiatorMoney: number;
                newRecipientMoney: number;
            }
        ) => Promise<void>;
        onVictoryModalClose: () => void;
        onAuctionBid: (amount: number) => Promise<void>;
        onAuctionPass: () => Promise<void>;
        onAuctionEnd: () => Promise<void>;
        onEliminationDialogClose: () => void;
    }

    let {
        showBuyPropertyModal,
        showPayRentModal,
        showCardModal,
        currentCard,
        propertyDialogState,
        tradeModalState,
        showVictoryModal,
        showAuctionModal,
        showEliminationDialog,
        eliminatedPlayer,
        bankruptcyMessage = null,
        gameState,
        playerSlotIndex,
        pendingLandingAction,
        canAffordProperty,
        canAffordRent,
        activeAuction,
        onBuyProperty,
        onDeclineBuy,
        onPayRent,
        onCardAcknowledge,
        onPropertyDialogClose,
        onPropertyMortgage,
        onPropertyUnmortgage,
        onPropertyBuildColony,
        onPropertyBuildCity,
        onPropertySellBuilding,
        onPropertySell,
        onTradeClose,
        onTradeOffer,
        onTradeAccept,
        onTradeReject,
        onTradeNegotiate,
        onVictoryModalClose,
        onAuctionBid,
        onAuctionPass,
        onAuctionEnd,
        onEliminationDialogClose
    } = $props();
</script>

<!-- Modals -->
<BuyPropertyModal
    isOpen={showBuyPropertyModal}
    propertyName={pendingLandingAction?.propertyName || ''}
    propertyPrice={pendingLandingAction?.propertyPrice || 0}
    propertyId={pendingLandingAction?.propertyId}
    canAfford={canAffordProperty}
    onbuy={onBuyProperty}
    ondecline={onDeclineBuy}
/>

<PayRentModal
    isOpen={showPayRentModal}
    propertyName={pendingLandingAction?.propertyName || ''}
    rent={pendingLandingAction?.rent || 0}
    ownerSlot={pendingLandingAction?.ownerSlot}
    ownerName={pendingLandingAction?.ownerName}
    propertyId={pendingLandingAction?.propertyId}
    {gameState}
    canAfford={canAffordRent}
    onpay={onPayRent}
/>

<CardModal isOpen={showCardModal} card={currentCard} onacknowledge={onCardAcknowledge} />

<PropertyDialog
    isOpen={propertyDialogState.isOpen}
    propertyId={propertyDialogState.propertyId}
    {gameState}
    {playerSlotIndex}
    onclose={onPropertyDialogClose}
    onMortgage={onPropertyMortgage}
    onUnmortgage={onPropertyUnmortgage}
    onBuildColony={onPropertyBuildColony}
    onBuildCity={onPropertyBuildCity}
    onSellBuilding={onPropertySellBuilding}
    onSellProperty={onPropertySell}
/>

<TradeModal
    isOpen={tradeModalState.isOpen}
    {gameState}
    {playerSlotIndex}
    tradeOffer={tradeModalState.tradeOffer}
    selectedRecipientSlot={tradeModalState.selectedRecipientSlot}
    onclose={onTradeClose}
    onoffer={onTradeOffer}
    onaccept={onTradeAccept}
    onreject={onTradeReject}
    onnegotiate={onTradeNegotiate}
/>

{#if gameState}
    {@const state = GalactopolyGameState.fromJSON(gameState)}
    {@const winner = state.endResult}
    {#if winner && winner !== 'DRAWN_GAME' && typeof winner === 'object'}
        <VictoryModal
            isOpen={showVictoryModal}
            {winner}
            isCurrentPlayer={winner.slotIndex === playerSlotIndex}
            onClose={onVictoryModalClose}
        />
    {/if}
{/if}

<AuctionModal
    isOpen={showAuctionModal}
    auction={activeAuction}
    {gameState}
    {playerSlotIndex}
    onbid={onAuctionBid}
    onpass={onAuctionPass}
    onEndAuction={onAuctionEnd}
/>

<EliminationDialog
    isOpen={showEliminationDialog}
    {eliminatedPlayer}
    {bankruptcyMessage}
    onClose={onEliminationDialogClose}
/>
