import type { Player, PendingGameData, SplashState } from '#lib/game/entities/gameTypes.js';
import type { SplashPlayMode } from '#lib/game/playMode.js';

const JSON_HEADERS = { 'Content-Type': 'application/json' } as const;

export interface CreateGameResponse {
    gameId: string;
    roomCode?: string;
    status: string;
    playMode?: SplashPlayMode;
    player: Player;
    playerSlotIndex: number;
}

export interface JoinGameResponse {
    success: boolean;
    player?: { slotIndex: number; name: string };
    gameStarted?: boolean;
}

export type GetGameResponse =
    | (PendingGameData & { status: 'PENDING' })
    | {
          status: string;
          gameId: string;
          gameState?: SplashState;
          playMode?: SplashPlayMode;
          rematchGameId?: string;
      };

export interface OpenGamesResponse {
    games: Record<string, unknown>[];
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    if (typeof body.error === 'string' && body.error.length > 0) return body.error;
    return fallback;
}

async function apiJson<T>(url: string, init: RequestInit | undefined, fallbackError: string): Promise<T> {
    const response = await fetch(url, init);
    if (!response.ok) {
        throw new Error(await readErrorMessage(response, fallbackError));
    }
    return response.json() as Promise<T>;
}

function postJson<T>(url: string, body: unknown, fallbackError: string): Promise<T> {
    return apiJson<T>(
        url,
        { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body) },
        fallbackError
    );
}

export class GameApiClient {
    static createGame(request: Record<string, unknown>): Promise<CreateGameResponse> {
        return postJson('/api/game/new', request, 'Failed to create game');
    }

    static getGame(gameId: string): Promise<GetGameResponse> {
        return apiJson(`/api/game/${gameId}`, undefined, 'Failed to get game');
    }

    static joinGame(gameId: string, playerName: string): Promise<JoinGameResponse> {
        return postJson(`/api/game/${gameId}/join`, { playerName }, 'Failed to join game');
    }

    static startGame(gameId: string, playerSlotIndex: number): Promise<unknown> {
        return postJson(`/api/game/${gameId}/start`, { playerSlotIndex }, 'Failed to start game');
    }

    static getOpenGames(): Promise<OpenGamesResponse> {
        return apiJson('/api/games/open', undefined, 'Failed to list open games');
    }

    static leaveGame(gameId: string, slotIndex: number): Promise<unknown> {
        return postJson(`/api/game/${gameId}/leave`, { slotIndex }, 'Failed to leave game');
    }

    static resign(gameId: string, slotIndex: number): Promise<unknown> {
        return postJson(`/api/game/${gameId}/resign`, { slotIndex }, 'Failed to resign');
    }

    static async completeLocalGame(gameId: string, gameState: SplashState): Promise<void> {
        await postJson(`/api/game/${gameId}/complete`, { gameState }, 'Failed to complete local game');
    }

    static rematch(
        gameId: string,
        playerSlotIndex: number,
        gameState?: SplashState
    ): Promise<{ rematchGameId: string; created: boolean }> {
        const body: { playerSlotIndex: number; gameState?: SplashState } = { playerSlotIndex };
        if (gameState) body.gameState = gameState;
        return postJson(`/api/game/${gameId}/rematch`, body, 'Failed to create rematch');
    }

    static arrive(gameId: string, playerSlotIndex: number): Promise<{ started: boolean }> {
        return postJson(
            `/api/game/${gameId}/arrive`,
            { playerSlotIndex },
            'Failed to record rematch arrival'
        );
    }
}
