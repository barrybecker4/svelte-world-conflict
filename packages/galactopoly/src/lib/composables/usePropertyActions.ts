/**
 * Composable for property action handlers
 */
import { GameApiClient } from '$lib/client/gameController/GameApiClient';
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';

export interface UsePropertyActionsCallbacks {
    onGameStateUpdate: (gameState: GalactopolyGameStateData) => void;
    onError: (error: string) => void;
    onPropertySold?: () => void;
}

export interface UsePropertyActionsReturn {
    handleMortgage: (propertyId: number) => Promise<void>;
    handleUnmortgage: (propertyId: number) => Promise<void>;
    handleBuildColony: (propertyId: number) => Promise<void>;
    handleBuildCity: (propertyId: number) => Promise<void>;
    handleSellBuilding: (propertyId: number) => Promise<void>;
    handleSellProperty: (propertyId: number) => Promise<void>;
}

export function usePropertyActions(
    gameId: string,
    playerId: string,
    callbacks: UsePropertyActionsCallbacks
): UsePropertyActionsReturn {
    const { onGameStateUpdate, onError, onPropertySold } = callbacks;

    async function handleMortgage(propertyId: number) {
        try {
            onError('');
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.mortgageProperty(playerId, propertyId, 'mortgage');
            if (result.gameState) {
                onGameStateUpdate(result.gameState);
            }
        } catch (err) {
            onError(err instanceof Error ? err.message : 'Failed to mortgage property');
        }
    }

    async function handleUnmortgage(propertyId: number) {
        try {
            onError('');
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.mortgageProperty(playerId, propertyId, 'unmortgage');
            if (result.gameState) {
                onGameStateUpdate(result.gameState);
            }
        } catch (err) {
            onError(err instanceof Error ? err.message : 'Failed to unmortgage property');
        }
    }

    async function handleBuildColony(propertyId: number) {
        try {
            onError('');
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.buildColony(playerId, propertyId);
            if (result.gameState) {
                onGameStateUpdate(result.gameState);
            }
        } catch (err) {
            onError(err instanceof Error ? err.message : 'Failed to build colony');
        }
    }

    async function handleBuildCity(propertyId: number) {
        try {
            onError('');
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.buildCity(playerId, propertyId);
            if (result.gameState) {
                onGameStateUpdate(result.gameState);
            }
        } catch (err) {
            onError(err instanceof Error ? err.message : 'Failed to build city');
        }
    }

    async function handleSellBuilding(propertyId: number) {
        try {
            onError('');
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.sellBuilding(playerId, propertyId);
            if (result.gameState) {
                onGameStateUpdate(result.gameState);
            }
        } catch (err) {
            onError(err instanceof Error ? err.message : 'Failed to sell building');
        }
    }

    async function handleSellProperty(propertyId: number) {
        try {
            onError('');
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.sellPropertyToBank(playerId, propertyId);
            if (result.gameState) {
                onGameStateUpdate(result.gameState);
                onPropertySold?.();
            }
        } catch (err) {
            onError(err instanceof Error ? err.message : 'Failed to sell property');
        }
    }

    return {
        handleMortgage,
        handleUnmortgage,
        handleBuildColony,
        handleBuildCity,
        handleSellBuilding,
        handleSellProperty
    };
}
