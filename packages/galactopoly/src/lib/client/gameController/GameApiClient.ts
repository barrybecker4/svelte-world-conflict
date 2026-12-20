/**
 * API client for Galactopoly game actions
 */
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import { toMortgagedPropertyIds } from '#lib/game/mechanics/MortgageManager.js';
import * as gameManagement from './api/gameManagement';
import * as gameActions from './api/gameActions';
import * as buildingActions from './api/buildingActions';
import * as tradeActions from './api/tradeActions';
import * as auctionActions from './api/auctionActions';

/** Normalize wire-format game state (mortgagedProperties as number[]). */
export function normalizeGameState(state: GalactopolyGameStateData): GalactopolyGameStateData {
    return {
        ...state,
        mortgagedProperties: toMortgagedPropertyIds(state.mortgagedProperties) as unknown as Set<number>
    };
}

export class GameApiClient {
    private gameId: string;

    constructor(gameId?: string) {
        this.gameId = gameId || '';
    }

    /**
     * Helper to make API requests with error handling
     */
    static async makeApiRequest<T>(url: string, options?: RequestInit, errorMessage?: string): Promise<T> {
        const response = await fetch(url, options);

        if (!response.ok) {
            const error = (await response.json()) as { error?: string };
            throw new Error(error.error || errorMessage || 'API request failed');
        }

        return response.json() as T;
    }

    /**
     * Helper to normalize response with gameState
     */
    static normalizeResponse<T>(data: T): T {
        if (data && typeof data === 'object' && 'gameState' in data && data.gameState) {
            (data as any).gameState = normalizeGameState(data.gameState as GalactopolyGameStateData);
        }
        return data;
    }

    /**
     * Instance method helper for API requests with gameState normalization
     */
    async makeRequest<T>(endpoint: string, options?: RequestInit, errorMessage?: string): Promise<T> {
        const url = `/api/game/${this.gameId}${endpoint}`;
        const data = await GameApiClient.makeApiRequest<T>(url, options, errorMessage);
        return GameApiClient.normalizeResponse(data);
    }

    // Game management methods
    static createGame = gameManagement.createGame;
    static getOpenGames = gameManagement.getOpenGames;
    getGameState = gameManagement.getGameState;
    joinGame = gameManagement.joinGame;
    startGame = gameManagement.startGame;
    leaveGame = gameManagement.leaveGame;
    notifyPlayerReconnect = gameManagement.notifyPlayerReconnect;

    // Game action methods
    rollDice = gameActions.rollDice;
    buyProperty = gameActions.buyProperty;
    endTurn = gameActions.endTurn;
    payRent = gameActions.payRent;
    drawCard = gameActions.drawCard;
    declineProperty = gameActions.declineProperty;
    executeCardAction = gameActions.executeCardAction;
    jailAction = gameActions.jailAction;
    bankrupt = gameActions.bankrupt;

    // Building action methods
    mortgageProperty = buildingActions.mortgageProperty;
    buildColony = buildingActions.buildColony;
    buildCity = buildingActions.buildCity;
    sellBuilding = buildingActions.sellBuilding;
    sellPropertyToBank = buildingActions.sellPropertyToBank;

    // Trade action methods
    offerTrade = tradeActions.offerTrade;
    acceptTrade = tradeActions.acceptTrade;
    rejectTrade = tradeActions.rejectTrade;
    negotiateTrade = tradeActions.negotiateTrade;

    // Auction action methods
    placeAuctionBid = auctionActions.placeAuctionBid;
    passOnAuction = auctionActions.passOnAuction;
    endAuction = auctionActions.endAuction;

    async rematch(playerSlotIndex: number): Promise<{ rematchGameId: string; created: boolean }> {
        return GameApiClient.makeApiRequest(
            `/api/game/${this.gameId}/rematch`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerSlotIndex })
            },
            'Failed to create rematch'
        );
    }

    async arrive(playerSlotIndex: number): Promise<{ started: boolean }> {
        return GameApiClient.makeApiRequest(
            `/api/game/${this.gameId}/arrive`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerSlotIndex })
            },
            'Failed to record rematch arrival'
        );
    }
}
