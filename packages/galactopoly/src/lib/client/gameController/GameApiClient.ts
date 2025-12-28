/**
 * API client for Galactopoly game actions
 */
import type { GameSettings, PlayerSlot } from '$lib/game/entities/gameTypes';

export class GameApiClient {
    private gameId: string;

    constructor(gameId?: string) {
        this.gameId = gameId || '';
    }

    static async createGame(data: {
        playerName: string;
        playerSlots: PlayerSlot[];
        settings: GameSettings;
    }): Promise<{
        gameId: string;
        player: { slotIndex: number; name: string };
        gameState?: any;
    }> {
        const response = await fetch('/api/game/new', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to create game');
        }

        return response.json();
    }

    async getGameState(): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}`);
        
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to get game state');
        }

        return response.json();
    }

    async rollDice(playerId: string): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}/roll`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to roll dice');
        }

        return response.json();
    }

    async buyProperty(playerId: string, propertyId: number): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}/buy-property`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to buy property');
        }

        return response.json();
    }

    async endTurn(playerId: string): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}/end-turn`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to end turn');
        }

        return response.json();
    }
}

