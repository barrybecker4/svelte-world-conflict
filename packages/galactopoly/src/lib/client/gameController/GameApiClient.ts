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
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to create game');
        }

        return response.json();
    }

    static async getOpenGames(): Promise<Array<{
        gameId: string;
        creator: string;
        playerCount: number;
        maxPlayers: number;
        createdAt: number;
        gameType: string;
        pendingConfiguration?: any;
        players: Array<{ slotIndex: number; name: string }>;
    }>> {
        const response = await fetch('/api/game/open');
        
        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to get open games');
        }

        return response.json();
    }

    async getGameState(): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}`);
        
        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to get game state');
        }

        return response.json();
    }

    async joinGame(playerName: string, slotIndex: number): Promise<{
        success: boolean;
        player: { slotIndex: number; name: string };
    }> {
        const response = await fetch(`/api/game/${this.gameId}/join`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerName, slotIndex })
        });

        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to join game');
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
            const error = await response.json() as { error?: string };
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
            const error = await response.json() as { error?: string };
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
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to end turn');
        }

        return response.json();
    }

    async payRent(playerId: string, propertyId: number, diceRoll?: number): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}/pay-rent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId, diceRoll })
        });

        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to pay rent');
        }

        return response.json();
    }

    async drawCard(playerId: string, cardType: 'random-events' | 'social-admin'): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}/draw-card`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, cardType })
        });

        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to draw card');
        }

        return response.json();
    }

    async executeCardAction(playerId: string, card: any): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}/execute-card-action`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, card })
        });

        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to execute card action');
        }

        return response.json();
    }

    async startGame(): Promise<{
        success: boolean;
        gameState?: any;
    }> {
        const response = await fetch(`/api/game/${this.gameId}/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });

        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to start game');
        }

        return response.json();
    }
}

