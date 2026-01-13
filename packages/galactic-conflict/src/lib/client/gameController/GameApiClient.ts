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
     * Create a new game
     */
    static async createGame(request: Partial<CreateGameRequest>): Promise<CreateGameResponse> {
        const response = await fetch('/api/game/new', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(request),
        });

        if (!response.ok) {
            const error: ApiErrorResponse = await response.json();
            throw new Error(error.error || 'Failed to create game');
        }

        return response.json();
    }

    /**
     * Get game state
     */
    static async getGame(gameId: string): Promise<any> {
        const response = await fetch(`/api/game/${gameId}`);

        if (!response.ok) {
            const error: ApiErrorResponse = await response.json();
            throw new Error(error.error || 'Failed to get game');
        }

        return response.json();
    }

    /**
     * Join a pending game
     */
    static async joinGame(gameId: string, playerName: string, slotIndex: number): Promise<JoinGameResponse> {
        const response = await fetch(`/api/game/${gameId}/join`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerName, slotIndex }),
        });

        if (!response.ok) {
            const error: ApiErrorResponse = await response.json();
            throw new Error(error.error || 'Failed to join game');
        }

        return response.json();
    }

    /**
     * Start a pending game
     */
    static async startGame(gameId: string): Promise<any> {
        const response = await fetch(`/api/game/${gameId}/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
        });

        if (!response.ok) {
            const error: ApiErrorResponse = await response.json();
            throw new Error(error.error || 'Failed to start game');
        }

        return response.json();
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
            const error: ApiErrorResponse = await response.json().catch(() => ({}));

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
        const response = await fetch(`/api/game/${gameId}/build-ships`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                playerId,
                planetId,
                shipCount,
            }),
        });

        if (!response.ok) {
            const error: ApiErrorResponse = await response.json();
            throw new Error(error.error || 'Failed to build ships');
        }

        return response.json();
    }

    /**
     * Get list of open games
     */
    static async getOpenGames(): Promise<any> {
        const response = await fetch('/api/games/open');

        if (!response.ok) {
            const error: ApiErrorResponse = await response.json();
            throw new Error(error.error || 'Failed to get open games');
        }

        return response.json();
    }

    /**
     * Resign from the game
     */
    static async resign(gameId: string, playerId: number): Promise<any> {
        const response = await fetch(`/api/game/${gameId}/resign`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId }),
        });

        if (!response.ok) {
            const error: ApiErrorResponse = await response.json();
            throw new Error(error.error || 'Failed to resign');
        }

        return response.json();
    }

    /**
     * Trigger event processing on the server.
     */
    static async processEvents(): Promise<any> {
        const response = await fetch('/api/admin/process-events', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
        });

        if (!response.ok) {
            const error: ApiErrorResponse = await response.json();
            throw new Error(error.error || 'Failed to process events');
        }

        return response.json();
    }
}
