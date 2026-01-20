/**
 * Composable for managing trade actions
 */
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import type { TradeOffer } from '$lib/game/entities/gameTypes';
import { GameApiClient } from '$lib/client/gameController/GameApiClient';

export interface UseTradeActionsState {
    isOpen: boolean;
    tradeOffer: TradeOffer | null;
    selectedRecipientSlot: number | null;
    mode: 'create' | 'view';
}

export interface TradeOfferData {
    recipientSlot: number;
    initiatorProperties: number[];
    recipientProperties: number[];
    initiatorMoney: number;
    recipientMoney: number;
}

export interface UseTradeActionsCallbacks {
    onGameStateUpdate: (gameState: GalactopolyGameStateData) => void;
    onError: (error: string) => void;
}

export interface UseTradeActionsReturn {
    state: UseTradeActionsState;
    handleTrade: () => void;
    handleTradeOffer: (offer: TradeOfferData) => Promise<void>;
    handleTradeAccept: (tradeId: string) => Promise<void>;
    handleTradeReject: (tradeId: string) => Promise<void>;
    handleTradeNegotiate: (tradeId: string, offer: {
        newInitiatorProperties: number[];
        newRecipientProperties: number[];
        newInitiatorMoney: number;
        newRecipientMoney: number;
    }) => Promise<void>;
}

/**
 * Composable for managing trade actions
 */
export function useTradeActions(
    getGameId: () => string,
    getPlayerId: () => string,
    getGameState: () => GalactopolyGameStateData | null,
    state: UseTradeActionsState,
    callbacks: UseTradeActionsCallbacks
): UseTradeActionsReturn {
    const handleTrade = (): void => {
        const gameState = getGameState();
        if (!gameState) return;
        console.log('[useTradeActions] handleTrade called, opening modal');
        console.log('[useTradeActions] Before: state.isOpen =', state.isOpen);
        state.isOpen = true;
        state.mode = 'create';
        state.tradeOffer = null;
        state.selectedRecipientSlot = null;
        console.log('[useTradeActions] After: state.isOpen =', state.isOpen);
    };

    const handleTradeOffer = async (offer: TradeOfferData): Promise<void> => {
        const gameState = getGameState();
        if (!gameState) return;
        try {
            callbacks.onError('');
            const apiClient = new GameApiClient(getGameId());
            const result = await apiClient.offerTrade(
                getPlayerId(),
                offer.recipientSlot,
                offer.initiatorProperties,
                offer.recipientProperties,
                offer.initiatorMoney,
                offer.recipientMoney
            );

            if (result.gameState) {
                callbacks.onGameStateUpdate(result.gameState);
            }
            state.isOpen = false;
        } catch (err) {
            callbacks.onError(err instanceof Error ? err.message : 'Failed to offer trade');
        }
    };

    const handleTradeAccept = async (tradeId: string): Promise<void> => {
        const gameState = getGameState();
        if (!gameState) return;
        try {
            callbacks.onError('');
            const apiClient = new GameApiClient(getGameId());
            const result = await apiClient.acceptTrade(getPlayerId(), tradeId);

            if (result.gameState) {
                callbacks.onGameStateUpdate(result.gameState);
            }
            state.isOpen = false;
        } catch (err) {
            callbacks.onError(err instanceof Error ? err.message : 'Failed to accept trade');
        }
    };

    const handleTradeReject = async (tradeId: string): Promise<void> => {
        const gameState = getGameState();
        if (!gameState) return;
        try {
            callbacks.onError('');
            const apiClient = new GameApiClient(getGameId());
            const result = await apiClient.rejectTrade(getPlayerId(), tradeId);

            if (result.gameState) {
                callbacks.onGameStateUpdate(result.gameState);
            }
            state.isOpen = false;
        } catch (err) {
            callbacks.onError(err instanceof Error ? err.message : 'Failed to reject trade');
        }
    };

    const handleTradeNegotiate = async (
        tradeId: string,
        offer: {
            newInitiatorProperties: number[];
            newRecipientProperties: number[];
            newInitiatorMoney: number;
            newRecipientMoney: number;
        }
    ): Promise<void> => {
        const gameState = getGameState();
        if (!gameState) return;
        try {
            callbacks.onError('');
            const apiClient = new GameApiClient(getGameId());
            const result = await apiClient.negotiateTrade(
                getPlayerId(),
                tradeId,
                offer.newInitiatorProperties,
                offer.newRecipientProperties,
                offer.newInitiatorMoney,
                offer.newRecipientMoney
            );

            if (result.gameState) {
                callbacks.onGameStateUpdate(result.gameState);
            }
            state.isOpen = false;
        } catch (err) {
            callbacks.onError(err instanceof Error ? err.message : 'Failed to negotiate trade');
        }
    };

    return {
        state,
        handleTrade,
        handleTradeOffer,
        handleTradeAccept,
        handleTradeReject,
        handleTradeNegotiate
    };
}
