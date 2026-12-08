import type { GameRecord, QDayState, OpenGameInfo } from '#lib/game/types.js';
import { postNamedSeatCreate, fetchGameById, fetchOpenGames, postNamedSeatJoin } from 'multiplayer-framework/shared';

export interface CreateGameResponse {
    gameId: string;
    playerSlotIndex: number;
    player: { slotIndex: number; name: string; color: string; isAI: boolean };
    gameState: QDayState;
}

export interface OpenGamesResponse {
    games: OpenGameInfo[];
}

export class GameApiClient {
    constructor(private gameId: string) {}

    async getGameState(): Promise<GameRecord> {
        return fetchGameById(this.gameId);
    }

    static async createGame(playerName: string): Promise<CreateGameResponse> {
        return postNamedSeatCreate({ playerName });
    }

    static async getOpenGames(): Promise<OpenGameInfo[]> {
        return fetchOpenGames();
    }

    static async joinGame(
        gameId: string,
        playerName: string,
        _preferredSlot?: number
    ): Promise<{ success: boolean; player: { slotIndex: number; name: string }; game: GameRecord }> {
        return postNamedSeatJoin(gameId, playerName);
    }
}
