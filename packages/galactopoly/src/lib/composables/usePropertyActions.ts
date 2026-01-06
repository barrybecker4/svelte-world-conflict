/**
 * Composable for property action handlers
 */
import { createApiClient, handleGameStateApiCall } from './utils/apiHelpers';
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
    getGameId: () => string,
    getPlayerId: () => string,
    callbacks: UsePropertyActionsCallbacks
): UsePropertyActionsReturn {
    const { onGameStateUpdate, onError, onPropertySold } = callbacks;
    const getApiClient = () => createApiClient(getGameId());

    async function handleMortgage(propertyId: number) {
        const playerId = getPlayerId();
        const apiClient = getApiClient();
        await handleGameStateApiCall(
            () => apiClient.mortgageProperty(playerId, propertyId, 'mortgage'),
            onError,
            onGameStateUpdate,
            'Failed to mortgage property'
        );
    }

    async function handleUnmortgage(propertyId: number) {
        const playerId = getPlayerId();
        const apiClient = getApiClient();
        await handleGameStateApiCall(
            () => apiClient.mortgageProperty(playerId, propertyId, 'unmortgage'),
            onError,
            onGameStateUpdate,
            'Failed to unmortgage property'
        );
    }

    async function handleBuildColony(propertyId: number) {
        const playerId = getPlayerId();
        const apiClient = getApiClient();
        await handleGameStateApiCall(
            () => apiClient.buildColony(playerId, propertyId),
            onError,
            onGameStateUpdate,
            'Failed to build colony'
        );
    }

    async function handleBuildCity(propertyId: number) {
        const playerId = getPlayerId();
        const apiClient = getApiClient();
        await handleGameStateApiCall(
            () => apiClient.buildCity(playerId, propertyId),
            onError,
            onGameStateUpdate,
            'Failed to build city'
        );
    }

    async function handleSellBuilding(propertyId: number) {
        const playerId = getPlayerId();
        const apiClient = getApiClient();
        await handleGameStateApiCall(
            () => apiClient.sellBuilding(playerId, propertyId),
            onError,
            onGameStateUpdate,
            'Failed to sell building'
        );
    }

    async function handleSellProperty(propertyId: number) {
        const playerId = getPlayerId();
        const apiClient = getApiClient();
        const result = await handleGameStateApiCall(
            () => apiClient.sellPropertyToBank(playerId, propertyId),
            onError,
            onGameStateUpdate,
            'Failed to sell property'
        );
        if (result?.gameState) {
            onPropertySold?.();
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
