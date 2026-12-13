import type { GameSettings, PendingGameData, PlayerSlot, SnakeState } from '#lib/game/entities/gameTypes.js';
import type { SnakePlayMode } from '#lib/game/playMode.js';

export interface CreateGameRequest {
    playerName: string;
    gameType?: 'MULTIPLAYER' | 'AI';
    playerSlots?: PlayerSlot[];
    settings?: Partial<GameSettings>;
}

export interface CreateGameResponse {
    gameId: string;
    status: string;
    playMode?: SnakePlayMode;
    player: { slotIndex: number; name: string };
    playerSlotIndex?: number;
    message?: string;
}

export interface JoinGameResponse {
    success: boolean;
    player?: { slotIndex: number; name: string };
    gameStarted?: boolean;
    error?: string;
}

export interface OpenGamesResponse {
    games: Record<string, unknown>[];
}

export type GetGameResponse =
    | PendingGameData
    | {
          status: 'ACTIVE' | 'COMPLETED';
          gameId: string;
          gameState?: SnakeState;
          playMode?: SnakePlayMode;
          rematchGameId?: string;
      }
    | { error: string; status?: undefined };

export class GameApiClient {
    private static async request<T>(
        url: string,
        options?: RequestInit,
        errorMessage = 'API request failed'
    ): Promise<T> {
        const response = await fetch(url, options);
        if (!response.ok) {
            const error = (await response.json().catch(() => ({}))) as { error?: string };
            throw new Error(error.error || errorMessage);
        }
        return response.json();
    }

    private static postJson<T>(url: string, body: unknown, errorMessage: string): Promise<T> {
        return this.request(
            url,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            },
            errorMessage
        );
    }

    static createGame(request: CreateGameRequest): Promise<CreateGameResponse> {
        return this.postJson('/api/game/new', request, 'Failed to create game');
    }

    static getGame(gameId: string): Promise<GetGameResponse> {
        return this.request(`/api/game/${gameId}`, undefined, 'Failed to get game');
    }

    static joinGame(gameId: string, playerName: string): Promise<JoinGameResponse> {
        return this.postJson(`/api/game/${gameId}/join`, { playerName }, 'Failed to join game');
    }

    static startGame(gameId: string, playerSlotIndex: number): Promise<void> {
        return this.postJson(
            `/api/game/${gameId}/start`,
            { playerSlotIndex },
            'Failed to start game'
        );
    }

    static getOpenGames(): Promise<OpenGamesResponse> {
        return this.request('/api/games/open');
    }

    static resolveRoomCode(code: string): Promise<{ gameId: string; roomCode: string }> {
        return this.request(
            `/api/games/code/${encodeURIComponent(code)}`,
            undefined,
            'Failed to look up room code'
        );
    }

    static quickPlay(playerName: string): Promise<{
        action: 'join' | 'create';
        gameId: string;
        player?: { slotIndex: number; name: string };
        roomCode?: string;
    }> {
        return this.postJson('/api/game/quick-play', { playerName }, 'Failed to start quick play');
    }

    static leaveGame(gameId: string, slotIndex: number): Promise<void> {
        return this.postJson(`/api/game/${gameId}/leave`, { slotIndex }, 'Failed to leave game');
    }

    static resign(gameId: string, slotIndex: number): Promise<void> {
        return this.postJson(`/api/game/${gameId}/resign`, { slotIndex }, 'Failed to resign');
    }

    static completeLocalGame(gameId: string, gameState: SnakeState): Promise<void> {
        return this.postJson(
            `/api/game/${gameId}/complete`,
            { gameState },
            'Failed to complete local game'
        );
    }

    static rematch(
        gameId: string,
        playerSlotIndex: number,
        gameState?: SnakeState
    ): Promise<{ rematchGameId: string; created: boolean }> {
        const body: { playerSlotIndex: number; gameState?: SnakeState } = { playerSlotIndex };
        if (gameState) body.gameState = gameState;
        return this.postJson(`/api/game/${gameId}/rematch`, body, 'Failed to create rematch');
    }

    static arrive(gameId: string, playerSlotIndex: number): Promise<{ started: boolean }> {
        return this.postJson(
            `/api/game/${gameId}/arrive`,
            { playerSlotIndex },
            'Failed to record rematch arrival'
        );
    }
}
