import type { Player, WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { WarfrontPlayMode } from '#lib/game/playMode.js';

export interface CreateGameResponse {
    gameId: string;
    status: string;
    playMode?: WarfrontPlayMode;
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
    playMode?: WarfrontPlayMode;
    lastUpdateAt?: number;
    players?: Player[];
    rematchGameId?: string;
    rematchArrivedSlots?: number[];
    [key: string]: unknown;
}

export interface OpenGamesResponse {
    games: Record<string, unknown>[];
}

export class GameApiClient {
    private static async makeApiRequest<T>(
        url: string,
        options?: RequestInit,
        errorMessage?: string
    ): Promise<T> {
        const response = await fetch(url, options);
        if (!response.ok) {
            const error = (await response.json().catch(() => ({}))) as { error?: string };
            throw new Error(error.error || errorMessage || 'API request failed');
        }
        return response.json();
    }

    private static postJson<T>(
        url: string,
        body: unknown,
        errorMessage: string,
        init?: Pick<RequestInit, 'keepalive'>
    ): Promise<T> {
        return this.makeApiRequest(
            url,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
                keepalive: init?.keepalive
            },
            errorMessage
        );
    }

    /** Wire-format JSON for WarfrontState (drops runtime-only arena grids). */
    private static serializeWarfrontBody(body: {
        gameState: WarfrontState;
        playerSlotIndex?: number;
    }): string {
        return JSON.stringify(body, (key, value) =>
            key === 'walkableGrid' || key === 'waterGrid' ? undefined : value
        );
    }

    private static postSlotAction(
        gameId: string,
        action: 'leave' | 'resign',
        slotIndex: number
    ): Promise<void> {
        return this.postJson(`/api/game/${gameId}/${action}`, { slotIndex }, `Failed to ${action}`);
    }

    static async createGame(request: Record<string, unknown>): Promise<CreateGameResponse> {
        return this.postJson('/api/game/new', request, 'Failed to create game');
    }

    static async getGame(gameId: string): Promise<GetGameResponse> {
        return this.makeApiRequest(`/api/game/${gameId}`, undefined, 'Failed to get game');
    }

    /** KV-only rematch id. Does not load the room snapshot. */
    static async getRematchGameId(gameId: string): Promise<string | undefined> {
        const data = await this.makeApiRequest<{ rematchGameId?: string }>(
            `/api/game/${gameId}?rematch=1`,
            undefined,
            'Failed to get rematch'
        );
        return data.rematchGameId;
    }

    static async joinGame(gameId: string, playerName: string): Promise<JoinGameResponse> {
        return this.postJson(`/api/game/${gameId}/join`, { playerName }, 'Failed to join game');
    }

    static async startGame(gameId: string, playerSlotIndex: number): Promise<void> {
        return this.postJson(
            `/api/game/${gameId}/start`,
            { playerSlotIndex },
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

    static completeLocalGame(gameId: string, gameState: WarfrontState): Promise<void> {
        return this.makeApiRequest(
            `/api/game/${gameId}/complete`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: this.serializeWarfrontBody({ gameState })
            },
            'Failed to complete local game'
        );
    }

    /**
     * Persist mid-match local progress for resume after reload / new tab.
     * Serializes once (no clone/parse) so the main thread stays responsive.
     */
    static checkpointLocalGame(
        gameId: string,
        gameState: WarfrontState,
        options?: { keepalive?: boolean }
    ): Promise<void> {
        return this.makeApiRequest(
            `/api/game/${gameId}/checkpoint`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: this.serializeWarfrontBody({ gameState }),
                keepalive: options?.keepalive
            },
            'Failed to checkpoint local game'
        );
    }

    static async rematch(
        gameId: string,
        playerSlotIndex: number,
        gameState?: WarfrontState
    ): Promise<{ rematchGameId: string; created: boolean }> {
        const body: { playerSlotIndex: number; gameState?: WarfrontState } = { playerSlotIndex };
        if (gameState) body.gameState = gameState;
        return this.makeApiRequest(
            `/api/game/${gameId}/rematch`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: gameState
                    ? this.serializeWarfrontBody({ playerSlotIndex, gameState })
                    : JSON.stringify(body)
            },
            'Failed to create rematch'
        );
    }

    static async arrive(
        gameId: string,
        playerSlotIndex: number
    ): Promise<{ started: boolean }> {
        return this.postJson(
            `/api/game/${gameId}/arrive`,
            { playerSlotIndex },
            'Failed to record rematch arrival'
        );
    }
}
