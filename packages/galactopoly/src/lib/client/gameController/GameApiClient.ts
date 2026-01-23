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

    /**
     * Helper to make API requests with error handling
     */
    private static async makeApiRequest<T>(
        url: string,
        options?: RequestInit,
        errorMessage?: string
    ): Promise<T> {
        const response = await fetch(url, options);

        if (!response.ok) {
            const error = await response.json() as { error?: string };
            throw new Error(error.error || errorMessage || 'API request failed');
        }

        return response.json() as T;
    }

    /**
     * Helper to normalize response with gameState
     */
    private static normalizeResponse<T>(data: T): T {
        if (data && typeof data === 'object' && 'gameState' in data && data.gameState) {
            (data as any).gameState = normalizeGameState(data.gameState as GalactopolyGameStateData);
        }
        return data;
    }

    /**
     * Instance method helper for API requests with gameState normalization
     */
    private async makeRequest<T>(
        endpoint: string,
        options?: RequestInit,
        errorMessage?: string
    ): Promise<T> {
        const url = `/api/game/${this.gameId}${endpoint}`;
        const data = await GameApiClient.makeApiRequest<T>(url, options, errorMessage);
        return GameApiClient.normalizeResponse(data);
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
        const result = await GameApiClient.makeApiRequest<{
            gameId: string;
            player: { slotIndex: number; name: string };
            gameState?: any;
        }>(
            '/api/game/new',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            },
            'Failed to create game'
        );
        return GameApiClient.normalizeResponse(result);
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
        return GameApiClient.makeApiRequest(
            '/api/games/open',
            undefined,
            'Failed to get open games'
        );
    }

    async getGameState(): Promise<any> {
        return this.makeRequest('', { method: 'GET' }, 'Failed to get game state');
    }

    async joinGame(playerName: string, slotIndex: number): Promise<{
        success: boolean;
        player: { slotIndex: number; name: string };
    }> {
        return this.makeRequest(
            '/join',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerName, slotIndex })
            },
            'Failed to join game'
        );
    }

    async rollDice(playerId: string): Promise<any> {
        return this.makeRequest(
            '/roll',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId })
            },
            'Failed to roll dice'
        );
    }

    async buyProperty(playerId: string, propertyId: number): Promise<any> {
        return this.makeRequest(
            '/buy-property',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, propertyId })
            },
            'Failed to buy property'
        );
    }

    async endTurn(playerId: string): Promise<any> {
        return this.makeRequest(
            '/end-turn',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId })
            },
            'Failed to end turn'
        );
    }

    async payRent(playerId: string, propertyId: number, diceRoll?: number): Promise<any> {
        return this.makeRequest(
            '/pay-rent',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, propertyId, diceRoll })
            },
            'Failed to pay rent'
        );
    }

    async drawCard(playerId: string, cardType: 'random-events' | 'social-admin'): Promise<any> {
        return this.makeRequest(
            '/draw-card',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, cardType })
            },
            'Failed to draw card'
        );
    }

    async declineProperty(playerId: string, propertyId: number): Promise<any> {
        return this.makeRequest(
            '/decline-property',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, propertyId })
            },
            'Failed to decline property'
        );
    }

    async executeCardAction(playerId: string, card: any): Promise<any> {
        return this.makeRequest(
            '/execute-card-action',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, card })
            },
            'Failed to execute card action'
        );
    }

    async startGame(): Promise<{
        success: boolean;
        gameState?: any;
    }> {
        return this.makeRequest(
            '/start',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            },
            'Failed to start game'
        );
    }

    async jailAction(playerId: string, action: 'pay' | 'use-card' | 'roll-doubles'): Promise<any> {
        return this.makeRequest(
            '/jail-action',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, action })
            },
            'Failed to execute jail action'
        );
    }

    async bankrupt(playerId: string): Promise<any> {
        return this.makeRequest(
            '/bankrupt',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId })
            },
            'Failed to declare bankruptcy'
        );
    }

    async mortgageProperty(playerId: string, propertyId: number, action: 'mortgage' | 'unmortgage'): Promise<any> {
        return this.makeRequest(
            '/mortgage',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, propertyId, action })
            },
            'Failed to mortgage property'
        );
    }

    async buildColony(playerId: string, propertyId: number): Promise<any> {
        return this.makeRequest(
            '/building',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, propertyId, action: 'buildColony' })
            },
            'Failed to build colony'
        );
    }

    async buildCity(playerId: string, propertyId: number): Promise<any> {
        return this.makeRequest(
            '/building',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, propertyId, action: 'buildCity' })
            },
            'Failed to build city'
        );
    }

    async sellBuilding(playerId: string, propertyId: number): Promise<any> {
        return this.makeRequest(
            '/building',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, propertyId, action: 'sellBuilding' })
            },
            'Failed to sell building'
        );
    }

    async sellPropertyToBank(playerId: string, propertyId: number): Promise<any> {
        return this.makeRequest(
            '/sell-property',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, propertyId })
            },
            'Failed to sell property'
        );
    }

    async offerTrade(
        playerId: string,
        recipientSlot: number,
        initiatorProperties: number[],
        recipientProperties: number[],
        initiatorMoney: number,
        recipientMoney: number
    ): Promise<any> {
        return this.makeRequest(
            '/trade/offer',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerId,
                    recipientSlot,
                    initiatorProperties,
                    recipientProperties,
                    initiatorMoney,
                    recipientMoney
                })
            },
            'Failed to offer trade'
        );
    }

    async acceptTrade(playerId: string, tradeId: string): Promise<any> {
        return this.makeRequest(
            '/trade/accept',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, tradeId })
            },
            'Failed to accept trade'
        );
    }

    async rejectTrade(playerId: string, tradeId: string): Promise<any> {
        return this.makeRequest(
            '/trade/reject',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, tradeId })
            },
            'Failed to reject trade'
        );
    }

    async negotiateTrade(
        playerId: string,
        tradeId: string,
        newInitiatorProperties: number[],
        newRecipientProperties: number[],
        newInitiatorMoney: number,
        newRecipientMoney: number
    ): Promise<any> {
        return this.makeRequest(
            '/trade/negotiate',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerId,
                    tradeId,
                    newInitiatorProperties,
                    newRecipientProperties,
                    newInitiatorMoney,
                    newRecipientMoney
                })
            },
            'Failed to negotiate trade'
        );
    }

    async placeAuctionBid(playerId: string, amount: number): Promise<any> {
        return this.makeRequest(
            '/auction/bid',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId, amount })
            },
            'Failed to place bid'
        );
    }

    async passOnAuction(playerId: string): Promise<any> {
        return this.makeRequest(
            '/auction/pass',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId })
            },
            'Failed to pass on auction'
        );
    }

    async endAuction(): Promise<any> {
        return this.makeRequest(
            '/auction/end',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            },
            'Failed to end auction'
        );
    }

    async leaveGame(playerId: string): Promise<any> {
        return this.makeRequest(
            '/leave',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId })
            },
            'Failed to leave game'
        );
    }
}

