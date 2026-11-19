/**
 * API client for Galactic Conflict game actions
 */

import type {
    CreateGameRequest,
    CreateGameResponse,
    GalacticGameStateData,
    JoinGameResponse
} from '#lib/game/entities/gameTypes.js';
import type { AdvanceSimulationPresentation } from '#lib/game/actions/types.js';
import { retryWithBackoff } from '#lib/client/utils/retryUtils.js';

interface ApiErrorResponse {
    error?: string;
}

export class GameApiClient {
    /**
     * Helper to make API requests with error handling
     */
    private static async makeApiRequest<T>(url: string, options?: RequestInit, errorMessage?: string): Promise<T> {
        let response: Response | null = null;
        try {
            response = await fetch(url, options);

            if (!response.ok) {
                const error: ApiErrorResponse = (await response.json().catch(() => ({}))) as ApiErrorResponse;
                throw new Error(error.error || errorMessage || 'API request failed');
            }

            return response.json();
        } catch (error) {
            // If we never got a response, it's a network error (fetch threw)
            if (!response) {
                throw new Error(
                    'Network error: Unable to connect to server. Please check your connection and try again.'
                );
            }

            // If error is a TypeError, it's likely a network error
            if (error instanceof TypeError) {
                throw new Error(
                    'Network error: Unable to connect to server. Please check your connection and try again.'
                );
            }

            // Re-throw if it's already an Error with a message
            if (error instanceof Error) {
                throw error;
            }
            // Otherwise wrap in Error
            throw new Error(errorMessage || 'API request failed');
        }
    }

    /**
     * Create a new game
     */
    static async createGame(request: Partial<CreateGameRequest>): Promise<CreateGameResponse> {
        return this.makeApiRequest<CreateGameResponse>(
            '/api/game/new',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(request)
            },
            'Failed to create game'
        );
    }

    /**
     * Get game state
     */
    static async getGame(gameId: string): Promise<any> {
        const url = `/api/game/${gameId}?_=${Date.now()}`;
        return this.makeApiRequest(url, { cache: 'no-store' }, 'Failed to get game');
    }

    /**
     * Join a pending game
     */
    static async joinGame(gameId: string, playerName: string, slotIndex?: number): Promise<JoinGameResponse> {
        const body: { playerName: string; slotIndex?: number } = { playerName };
        if (slotIndex !== undefined) {
            body.slotIndex = slotIndex;
        }
        return this.makeApiRequest<JoinGameResponse>(
            `/api/game/${gameId}/join`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            },
            'Failed to join game'
        );
    }

    /**
     * Start a pending game
     */
    static async startGame(gameId: string): Promise<any> {
        return this.makeApiRequest(
            `/api/game/${gameId}/start`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            },
            'Failed to start game'
        );
    }

    /**
     * Send an armada from one planet to another.
     * Server handles retries for version conflicts.
     * Client handles 429 rate limit errors with exponential backoff retry.
     */
    static async sendArmada(
        gameId: string,
        playerId: number,
        sourcePlanetId: number,
        destinationPlanetId: number,
        shipCount: number
    ): Promise<any> {
        const makeRequest = () =>
            fetch(`/api/game/${gameId}/send-armada`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerId,
                    sourcePlanetId,
                    destinationPlanetId,
                    shipCount
                })
            });

        const response = await retryWithBackoff(makeRequest);

        if (!response.ok) {
            const error: ApiErrorResponse = (await response.json().catch(() => ({}))) as ApiErrorResponse;

            // Provide user-friendly error messages
            if (response.status === 429) {
                throw new Error('Rate limited - please wait a moment and try again');
            }

            throw new Error(error.error || 'Failed to send armada');
        }

        return response.json();
    }

    /**
     * Build ships at a planet.
     * Server handles retries for version conflicts.
     */
    static async buildShips(gameId: string, playerId: number, planetId: number, shipCount: number): Promise<any> {
        return this.makeApiRequest(
            `/api/game/${gameId}/build-ships`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerId,
                    planetId,
                    shipCount
                })
            },
            'Failed to build ships'
        );
    }

    /**
     * Get list of open games
     */
    static async getOpenGames(): Promise<any> {
        return this.makeApiRequest('/api/games/open', undefined, 'Failed to get open games');
    }

    /**
     * Leave a game (from waiting room)
     */
    static async leaveGame(gameId: string, playerId: string): Promise<any> {
        return this.makeApiRequest(
            `/api/game/${gameId}/leave`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId })
            },
            'Failed to leave game'
        );
    }

    /**
     * Resign from the game
     */
    static async resign(gameId: string, playerId: number): Promise<any> {
        return this.makeApiRequest(
            `/api/game/${gameId}/resign`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId })
            },
            'Failed to resign'
        );
    }

    /**
     * Create or return linked rematch sibling for a completed game.
     */
    static async rematch(
        gameId: string,
        playerSlotIndex: number
    ): Promise<{ rematchGameId: string; created: boolean }> {
        return this.makeApiRequest(
            `/api/game/${gameId}/rematch`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerSlotIndex })
            },
            'Failed to create rematch'
        );
    }

    /**
     * Record rematch lobby arrival for a seated human.
     */
    static async arrive(gameId: string, playerSlotIndex: number): Promise<{ started: boolean }> {
        return this.makeApiRequest(
            `/api/game/${gameId}/arrive`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerSlotIndex })
            },
            'Failed to record rematch arrival'
        );
    }

    /**
     * Trigger event processing on the server.
     */
    static async processEvents(): Promise<any> {
        return this.makeApiRequest(
            '/api/admin/process-events',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            },
            'Failed to process events'
        );
    }

    /**
     * Process simulation events for one game and return presentation for battle animations.
     */
    static async processGameEvents(gameId: string): Promise<{
        processed: boolean;
        gameState: GalacticGameStateData;
        actionSeq: number;
        presentation?: AdvanceSimulationPresentation;
    }> {
        return this.makeApiRequest(
            `/api/game/${gameId}/process-events`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            },
            'Failed to process game events'
        );
    }
}
