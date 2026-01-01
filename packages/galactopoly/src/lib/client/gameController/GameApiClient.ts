/**
 * API client for Galactopoly game actions
 */
import type { GameSettings, PlayerSlot, GalactopolyGameStateData } from '$lib/game/entities/gameTypes';

/**
 * Normalize game state by converting mortgagedProperties array to Set
 * This is needed because JSON serialization converts Sets to arrays
 */
export function normalizeGameState(state: GalactopolyGameStateData): GalactopolyGameStateData {
    const newState = { ...state };
    if (Array.isArray(newState.mortgagedProperties)) {
        newState.mortgagedProperties = new Set(newState.mortgagedProperties);
    }
    return newState;
}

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

        const result = await response.json() as {
            gameId: string;
            player: { slotIndex: number; name: string };
            gameState?: any;
        };
        // Normalize gameState if present
        if (result.gameState) {
            result.gameState = normalizeGameState(result.gameState);
        }
        return result;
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

        const data = await response.json() as any;
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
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

        const data = await response.json() as any;
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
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

        const data = await response.json() as any;
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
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

        const data = await response.json() as any;
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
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

        const data = await response.json() as any;
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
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

        const data = await response.json() as any;
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
    }

    async declineProperty(playerId: string, propertyId: number): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}/decline-property`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId })
        });

        if (!response.ok) {
            const error = (await response.json()) as { error?: string };
            throw new Error(error.error || 'Failed to decline property');
        }

        const data = (await response.json()) as any;
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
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

        const data = await response.json() as {
            success: boolean;
            gameState?: any;
        };
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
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

        const data = await response.json() as {
            success: boolean;
            gameState?: any;
        };
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
    }

    async jailAction(playerId: string, action: 'pay' | 'use-card' | 'roll-doubles'): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}/jail-action`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, action })
        });

        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to execute jail action');
        }

        const data = await response.json() as any;
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
    }

    async bankrupt(playerId: string): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}/bankrupt`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId })
        });

        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to declare bankruptcy');
        }

        const data = await response.json() as any;
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
    }

    async mortgageProperty(playerId: string, propertyId: number, action: 'mortgage' | 'unmortgage'): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}/mortgage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId, action })
        });

        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to mortgage property');
        }

        const data = await response.json() as any;
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
    }

    async buildColony(playerId: string, propertyId: number): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}/build`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId, action: 'buildColony' })
        });

        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to build colony');
        }

        const data = await response.json() as any;
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
    }

    async buildCity(playerId: string, propertyId: number): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}/build`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId, action: 'buildCity' })
        });

        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to build city');
        }

        const data = await response.json() as any;
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
    }

    async sellBuilding(playerId: string, propertyId: number): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}/build`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId, action: 'sellBuilding' })
        });

        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to sell building');
        }

        const data = await response.json() as any;
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
    }

    async sellPropertyToBank(playerId: string, propertyId: number): Promise<any> {
        const response = await fetch(`/api/game/${this.gameId}/sell-property`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId })
        });

        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || 'Failed to sell property');
        }

        const data = await response.json() as any;
        // Normalize gameState if present
        if (data.gameState) {
            data.gameState = normalizeGameState(data.gameState);
        }
        return data;
    }
}

