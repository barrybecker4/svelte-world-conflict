import type { GameRecord, OpenGameInfo } from '$lib/game/types';
import {
    postNamedSeatCreate,
    fetchNamedSeatGameState,
    fetchOpenGames,
    postNamedSeatJoin,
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

export interface ClaimResponse {
    ok: boolean;
    reason?: string;
    pointsDelta?: number;
    game?: GameRecord;
}

export class GameApiClient {
    constructor(private gameId: string) {}

    async getGameState(forSlot: number | null): Promise<GameRecord> {
        return fetchNamedSeatGameState(this.gameId, forSlot);
    }

    static async createGame(
        playerName: string,
        opts?: { maxPlayers?: number; showTriads?: boolean }
    ): Promise<CreateGameResponse> {
        return postNamedSeatCreate({
            playerName,
            maxPlayers: opts?.maxPlayers,
            showTriads: opts?.showTriads
        });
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

    async claim(body: { playerSlotIndex: number; cardIds: string[] }): Promise<ClaimResponse> {
        return postJsonRejectingConflict(`/api/game/${this.gameId}/claim`, body, 'claim match');
    }
}
