import type { Player, WarfrontState } from '$lib/game/entities/gameTypes';

export interface CreateGameResponse {
    gameId: string;
    status: string;
    player: Player;
    playerSlotIndex: number;
    message?: string;
}

export interface JoinGameResponse {
    success: boolean;
    player?: Player;
    gameStarted?: boolean;
    gameState?: WarfrontState;
    canStart?: boolean;
}

export interface GetGameResponse {
    gameId?: string;
    status?: string;
    gameState?: WarfrontState;
    lastUpdateAt?: number;
    players?: Player[];
    [key: string]: unknown;
}

export interface OpenGamesResponse {
    games: Record<string, unknown>[];
}

export class GameApiClient {
    private static async makeApiRequest<T>(url: string, options?: RequestInit, errorMessage?: string): Promise<T> {
        const response = await fetch(url, options);
        if (!response.ok) {
            const error = (await response.json().catch(() => ({}))) as { error?: string };
            throw new Error(error.error || errorMessage || 'API request failed');
        }
        return response.json();
    }

    private static postSlotAction(gameId: string, action: 'leave' | 'resign', slotIndex: number): Promise<void> {
        return this.makeApiRequest(
            `/api/game/${gameId}/${action}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slotIndex })
            },
            `Failed to ${action}`
        );
    }

    static async createGame(request: Record<string, unknown>): Promise<CreateGameResponse> {
        return this.makeApiRequest(
            '/api/game/new',
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(request)
            },
            'Failed to create game'
        );
    }

    static async getGame(gameId: string): Promise<GetGameResponse> {
        return this.makeApiRequest(`/api/game/${gameId}`, undefined, 'Failed to get game');
    }

    static async joinGame(gameId: string, playerName: string): Promise<JoinGameResponse> {
        return this.makeApiRequest(
            `/api/game/${gameId}/join`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerName })
            },
            'Failed to join game'
        );
    }

    static async startGame(gameId: string, playerSlotIndex: number): Promise<void> {
        return this.makeApiRequest(
            `/api/game/${gameId}/start`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerSlotIndex })
            },
            'Failed to start game'
        );
    }

    static async getOpenGames(): Promise<OpenGamesResponse> {
        return this.makeApiRequest<OpenGamesResponse>('/api/games/open');
    }

    static leaveGame(gameId: string, slotIndex: number): Promise<void> {
        return this.postSlotAction(gameId, 'leave', slotIndex);
    }

    static resign(gameId: string, slotIndex: number): Promise<void> {
        return this.postSlotAction(gameId, 'resign', slotIndex);
    }
}
