/**
 * Composable for managing trade actions
 */
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import type { TradeOffer } from '#lib/game/entities/gameTypes.js';
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';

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
    refreshIfOutOfDate: (err: unknown) => Promise<boolean>;
}

export interface UseTradeActionsReturn {
    state: UseTradeActionsState;
    handleTrade: () => void;
    handleTradeOffer: (offer: TradeOfferData) => Promise<void>;
    handleTradeAccept: (tradeId: string) => Promise<void>;
    handleTradeReject: (tradeId: string) => Promise<void>;
    handleTradeNegotiate: (
        tradeId: string,
        offer: {
            newInitiatorProperties: number[];
            newRecipientProperties: number[];
            newInitiatorMoney: number;
            newRecipientMoney: number;
        }
    ) => Promise<void>;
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
    const closeTradeUi = (): void => {
        state.isOpen = false;
        state.tradeOffer = null;
        state.mode = 'create';
    };

    const handleTrade = (): void => {
        const gameState = getGameState();
        if (!gameState) return;
        state.isOpen = true;
        state.mode = 'create';
        state.tradeOffer = null;
        state.selectedRecipientSlot = null;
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
            closeTradeUi();
        } catch (err) {
            if (await callbacks.refreshIfOutOfDate(err)) {
                closeTradeUi();
                return;
            }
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
            if (result.gameState?.pendingTrades?.some(t => t.id === tradeId && t.status === 'pending')) {
                callbacks.onError('Trade offer is still pending. Please try again.');
                return;
            }
            closeTradeUi();
        } catch (err) {
            if (await callbacks.refreshIfOutOfDate(err)) {
                closeTradeUi();
                return;
            }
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
            // Guard against silent no-op success when a desynced local id was sent (issue #558).
            if (result.gameState?.pendingTrades?.some(t => t.id === tradeId && t.status === 'pending')) {
                callbacks.onError('Trade offer is still pending. Please try again.');
                return;
            }
            closeTradeUi();
        } catch (err) {
            if (await callbacks.refreshIfOutOfDate(err)) {
                closeTradeUi();
                return;
            }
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
            closeTradeUi();
        } catch (err) {
            if (await callbacks.refreshIfOutOfDate(err)) {
                closeTradeUi();
                return;
            }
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
