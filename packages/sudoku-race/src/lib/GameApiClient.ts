import type { GameRecord, OpenGameInfo } from '#lib/game/types.js';
import {
    postNamedSeatCreate,
    fetchNamedSeatGameState,
    fetchOpenGames,
    postNamedSeatJoin,
    postJsonRejectingConflict,
    postNamedSeatStart,
    postRematch,
    postRematchArrive,
    postJson
} from 'multiplayer-framework/shared';

export interface CreateGameResponse {
    gameId: string;
    roomCode?: string;
    playerSlotIndex: number;
    player: GameRecord['players'][0];
    game: GameRecord;
}

export interface OpenGamesResponse {
    games: OpenGameInfo[];
}

export interface RematchResponse {
    rematchGameId: string;
    game: GameRecord;
    created: boolean;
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
            showValidationReasons?: boolean;
            allowPencilMarks?: boolean;
            allowCellNotes?: boolean;
            mistakeLimit?: number;
        }
    ): Promise<CreateGameResponse> {
        return postNamedSeatCreate({ playerName, ...opts });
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

    async start(playerSlotIndex: number): Promise<{ success: boolean; game: GameRecord }> {
        return postNamedSeatStart(this.gameId, playerSlotIndex);
    }
    async leave(playerSlotIndex: number): Promise<{ success: boolean }> {
        return postJson(`/api/game/${this.gameId}/leave`, { slotIndex: playerSlotIndex }, 'leave game');
    }


    async setCell(body: {
        playerSlotIndex: number;
        row: number;
        col: number;
        value: number;
    }): Promise<{
        ok: boolean;
        game?: GameRecord;
        gameEnded?: boolean;
        mistake?: boolean;
        eliminated?: boolean;
        reason?: string;
    }> {
        return postJsonRejectingConflict(`/api/game/${this.gameId}/set-cell`, body, 'set cell');
    }

    async rematch(playerSlotIndex: number): Promise<RematchResponse> {
        return postRematch(this.gameId, playerSlotIndex);
    }

    async arrive(playerSlotIndex: number): Promise<{ started: boolean; game: GameRecord }> {
        return postRematchArrive(this.gameId, playerSlotIndex);
    }
}
