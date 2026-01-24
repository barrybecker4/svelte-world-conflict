/**
 * API client for Galactic Conflict game actions
 */

import type { CreateGameRequest, CreateGameResponse, JoinGameResponse } from '$lib/game/entities/gameTypes';

interface ApiErrorResponse {
    error?: string;
}

/**
 * Retry a request with exponential backoff when rate limited
 */
async function retryWithBackoff<T>(
    fn: () => Promise<Response>,
    maxRetries: number = 3,
    baseDelayMs: number = 500
): Promise<Response> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            const response = await fn();

            // If we get a 429, check if we should retry
            if (response.status === 429 && attempt < maxRetries) {
                // Check for Retry-After header
                const retryAfter = response.headers.get('Retry-After');
                let delayMs: number;

                if (retryAfter) {
                    // Parse Retry-After header (can be seconds or HTTP date)
                    const retryAfterSeconds = parseInt(retryAfter, 10);
                    if (!isNaN(retryAfterSeconds)) {
                        delayMs = retryAfterSeconds * 1000;
                    } else {
                        // Try parsing as HTTP date
                        const retryDate = new Date(retryAfter).getTime();
                        const now = Date.now();
                        delayMs = Math.max(0, retryDate - now);
                    }
                    // Use exponential backoff if Retry-After is too short
                    delayMs = Math.max(delayMs, baseDelayMs * Math.pow(2, attempt));
                } else {
                    // Exponential backoff: 200ms, 400ms, 800ms
                    delayMs = baseDelayMs * Math.pow(2, attempt);
                }

                await new Promise(resolve => setTimeout(resolve, delayMs));
                continue; // Retry
            }

            return response;
        } catch (error) {
            lastError = error instanceof Error ? error : new Error(String(error));
            // Don't retry on non-429 errors
            throw lastError;
        }
    }

    // If we exhausted retries, throw the last error
    throw lastError || new Error('Request failed after retries');
}

export class GameApiClient {
    /**
     * Helper to make API requests with error handling
     */
    private static async makeApiRequest<T>(
        url: string,
        options?: RequestInit,
        errorMessage?: string
    ): Promise<T> {
        let response: Response | null = null;
        try {
            response = await fetch(url, options);

            if (!response.ok) {
                const error: ApiErrorResponse = await response.json().catch(() => ({})) as ApiErrorResponse;
                throw new Error(error.error || errorMessage || 'API request failed');
            }

            return response.json();
        } catch (error) {
            // If we never got a response, it's definitely a network error
            // (fetch threw before returning a response)
            if (!response) {
                throw new Error('Network error: Unable to connect to server. Please check your connection and try again.');
            }
            
            // If we got a response but something else failed, check the error
            // Handle network errors (fetch failed, connection refused, etc.)
            const originalMessage = error instanceof Error ? error.message : String(error);
            const messageTrimmed = originalMessage.trim();
            const messageLower = messageTrimmed.toLowerCase();
            const errorName = error instanceof Error ? error.name : '';
            
            // Check for common network error patterns
            const isNetworkError = 
                error instanceof TypeError ||
                errorName === 'TypeError' ||
                errorName === 'NetworkError' ||
                messageLower === 'fetch failed' ||
                messageTrimmed === 'fetch failed' ||
                messageLower.includes('fetch') ||
                messageLower.includes('network') ||
                messageLower.includes('failed') ||
                messageLower.includes('connection') ||
                messageLower.includes('refused') ||
                messageLower.includes('econnrefused') ||
                messageLower.includes('enotfound') ||
                messageLower.includes('timeout') ||
                messageLower.includes('aborted') ||
                messageLower.includes('load failed');
            
            if (isNetworkError) {
                throw new Error('Network error: Unable to connect to server. Please check your connection and try again.');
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
                body: JSON.stringify(request),
            },
            'Failed to create game'
        );
    }

    /**
     * Get game state
     */
    static async getGame(gameId: string): Promise<any> {
        return this.makeApiRequest(`/api/game/${gameId}`, undefined, 'Failed to get game');
    }

    /**
     * Join a pending game
     */
    static async joinGame(gameId: string, playerName: string, slotIndex: number): Promise<JoinGameResponse> {
        return this.makeApiRequest<JoinGameResponse>(
            `/api/game/${gameId}/join`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerName, slotIndex }),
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
                headers: { 'Content-Type': 'application/json' },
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
        const makeRequest = () => fetch(`/api/game/${gameId}/send-armada`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                playerId,
                sourcePlanetId,
                destinationPlanetId,
                shipCount,
            }),
        });

        const response = await retryWithBackoff(makeRequest);

        if (!response.ok) {
            const error: ApiErrorResponse = await response.json().catch(() => ({})) as ApiErrorResponse;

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
    static async buildShips(
        gameId: string,
        playerId: number,
        planetId: number,
        shipCount: number
    ): Promise<any> {
        return this.makeApiRequest(
            `/api/game/${gameId}/build-ships`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerId,
                    planetId,
                    shipCount,
                }),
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
                body: JSON.stringify({ playerId }),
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
                body: JSON.stringify({ playerId }),
            },
            'Failed to resign'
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
                headers: { 'Content-Type': 'application/json' },
            },
            'Failed to process events'
        );
    }
}
