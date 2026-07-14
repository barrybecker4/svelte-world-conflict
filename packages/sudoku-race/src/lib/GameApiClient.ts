import type { GameRecord, OpenGameInfo } from '$lib/game/types';
import {
    postNamedSeatCreate,
    fetchNamedSeatGameState,
    fetchOpenGames,
    postNamedSeatJoin,
    postJson,
    postJsonRejectingConflict,
    postNamedSeatStart
} from 'multiplayer-framework/shared';

export interface CreateGameResponse {
    gameId: string;
    playerSlotIndex: number;
    player: GameRecord['players'][0];
    game: GameRecord;
}

export interface OpenGamesResponse {
    games: OpenGameInfo[];
}

export class GameApiClient {
    constructor(private gameId: string) {}

    async getGameState(forSlot: number | null): Promise<GameRecord> {
        return fetchNamedSeatGameState(this.gameId, forSlot);
    }

    static async createGame(
        playerName: string,
        opts?: {
            maxPlayers?: number;
            playMode?: string;
            difficulty?: string;
            gridSize?: number;
            allowValidation?: boolean;
            allowPencilMarks?: boolean;
        }
    ): Promise<CreateGameResponse> {
        return postNamedSeatCreate({ playerName, ...opts });
    }

    static async getOpenGames(): Promise<OpenGameInfo[]> {
        return fetchOpenGames();
    }

    static async joinGame(
        gameId: string,
        playerName: string
    ): Promise<{ success: boolean; player: { slotIndex: number; name: string }; game: GameRecord }> {
        return postNamedSeatJoin(gameId, playerName);
    }

    async start(playerSlotIndex: number): Promise<{ success: boolean; game: GameRecord }> {
        return postNamedSeatStart(this.gameId, playerSlotIndex);
    }

    async setCell(body: {
        playerSlotIndex: number;
        row: number;
        col: number;
        value: number;
    }): Promise<{ ok: boolean; game?: GameRecord; gameEnded?: boolean; reason?: string }> {
        return postJsonRejectingConflict(`/api/game/${this.gameId}/set-cell`, body, 'set cell');
    }

    async validate(playerSlotIndex: number): Promise<{ ok: boolean; game?: GameRecord; reason?: string }> {
        return postJson(`/api/game/${this.gameId}/validate`, { playerSlotIndex }, 'validate');
    }
}
