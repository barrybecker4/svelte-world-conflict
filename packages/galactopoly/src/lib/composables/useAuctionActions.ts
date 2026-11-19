/**
 * Composable for managing auction actions
 */
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
import { addEvent } from '#lib/client/stores/playerEventStore.js';
import type { PlayerEventPayload } from '#lib/game/utils/playerEventFactory.js';
import { logger } from 'multiplayer-framework/shared';

function addPlayerEventsFromResponse(playerEvent: PlayerEventPayload | PlayerEventPayload[] | undefined): void {
    if (!playerEvent) return;
    const events = Array.isArray(playerEvent) ? playerEvent : [playerEvent];
    for (const event of events) {
        addEvent(event);
    }
}

export interface UseAuctionActionsCallbacks {
    onGameStateUpdate: (gameState: GalactopolyGameStateData) => void;
    onError: (error: string) => void;
    refreshIfOutOfDate: (err: unknown) => Promise<boolean>;
}

export interface UseAuctionActionsReturn {
    handleAuctionBid: (amount: number) => Promise<void>;
    handleAuctionPass: () => Promise<void>;
    handleEndAuction: () => Promise<void>;
}

/**
 * Composable for managing auction actions
 */
export function useAuctionActions(
    getGameId: () => string,
    getPlayerId: () => string,
    callbacks: UseAuctionActionsCallbacks
): UseAuctionActionsReturn {
    const handleAuctionBid = async (amount: number): Promise<void> => {
        try {
            callbacks.onError('');
            const apiClient = new GameApiClient(getGameId());
            const result = await apiClient.placeAuctionBid(getPlayerId(), amount);

            if (result?.gameState) {
                callbacks.onGameStateUpdate(result.gameState);
            }
            if (result?.playerEvent) {
                addPlayerEventsFromResponse(result.playerEvent);
            }
        } catch (err) {
            if (await callbacks.refreshIfOutOfDate(err)) return;
            callbacks.onError(err instanceof Error ? err.message : 'Failed to place bid');
            throw err; // Re-throw so modal can handle it
        }
    };

    const handleAuctionPass = async (): Promise<void> => {
        try {
            callbacks.onError('');
            const apiClient = new GameApiClient(getGameId());
            const result = await apiClient.passOnAuction(getPlayerId());

            if (result?.gameState) {
                callbacks.onGameStateUpdate(result.gameState);
            }
            if (result?.playerEvent) {
                addPlayerEventsFromResponse(result.playerEvent);
            }
        } catch (err) {
            if (await callbacks.refreshIfOutOfDate(err)) return;
            callbacks.onError(err instanceof Error ? err.message : 'Failed to pass on auction');
            throw err; // Re-throw so modal can handle it
        }
    };

    const handleEndAuction = async (): Promise<void> => {
        try {
            callbacks.onError('');
            const apiClient = new GameApiClient(getGameId());
            const result = await apiClient.endAuction();
            if (result?.gameState) {
                callbacks.onGameStateUpdate(result.gameState);
            }
            if (result?.playerEvent) {
                addPlayerEventsFromResponse(result.playerEvent);
            }
        } catch (err) {
            if (await callbacks.refreshIfOutOfDate(err)) return;
            const errorMessage = err instanceof Error ? err.message : 'Failed to end auction';
            callbacks.onError(errorMessage);
            logger.warn('Failed to end auction:', err);
        }
    };

    return {
        handleAuctionBid,
        handleAuctionPass,
        handleEndAuction
    };
}
