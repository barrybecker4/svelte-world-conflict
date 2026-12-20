import type { AiDifficulty, BarricadeState, Cell, GameRecord, OpenGameInfo, Wall } from '#lib/game/types.js';
import {
    postNamedSeatCreate,
    fetchGameById,
    fetchOpenGames,
    postNamedSeatJoin,
    postNamedSeatStart,
    postJson,
    postRematch,
    postRematchArrive
} from 'multiplayer-framework/shared';

export type CreateGameSeat =
    { kind: 'human'; name: string } | { kind: 'open' } | { kind: 'ai'; difficulty: AiDifficulty };

export interface CreateGameResponse {
    gameId: string;
    roomCode?: string;
    playerSlotIndex: number;
    player: {
        slotIndex: number;
        name: string;
        color: string;
        isAI: boolean;
        aiDifficulty?: AiDifficulty;
    };
    gameState: BarricadeState;
}

export type RematchResponse = {
    rematchGameId: string;
    game: GameRecord;
    created: boolean;
};

export interface ActResponse {
    success: boolean;
    gameState: BarricadeState;
    status: string;
    game: GameRecord;
}

export class GameApiClient {
    constructor(private gameId: string) {}

    async getGameState(): Promise<GameRecord> {
        return fetchGameById(this.gameId);
    }

    static async createGame(seats: CreateGameSeat[], turnSeconds: number): Promise<CreateGameResponse> {
        return postNamedSeatCreate({ seats, turnSeconds });
    }

    static async getOpenGames(): Promise<OpenGameInfo[]> {
        return fetchOpenGames();
    }

    static async joinGame(
        gameId: string,
        playerName: string,
        options?: { slotIndex?: number }
    ): Promise<{ success: boolean; player: { slotIndex: number; name: string }; game: GameRecord }> {
        return postNamedSeatJoin(gameId, playerName, options);
    }

    async leave(playerSlotIndex: number): Promise<{ success: boolean }> {
        return postJson(`/api/game/${this.gameId}/leave`, { slotIndex: playerSlotIndex }, 'leave game');
    }

    async act(body: {
        type: 'pawn' | 'wall' | 'skip' | 'ai';
        from?: Cell;
        to?: Cell;
        wall?: Wall;
        playerSlotIndex?: number;
    }): Promise<ActResponse> {
        return postJson(`/api/game/${this.gameId}/act`, body, 'play');
    }

    async resign(playerSlotIndex: number): Promise<ActResponse> {
        return postJson(`/api/game/${this.gameId}/resign`, { playerSlotIndex }, 'resign');
    }

    async start(playerSlotIndex: number): Promise<{ success: boolean; game: GameRecord }> {
        return postNamedSeatStart(this.gameId, playerSlotIndex);
    }

    async rematch(playerSlotIndex: number): Promise<RematchResponse> {
        return postRematch(this.gameId, playerSlotIndex);
    }

    async arrive(playerSlotIndex: number): Promise<{ started: boolean; game: GameRecord }> {
        return postRematchArrive(this.gameId, playerSlotIndex);
    }
}
