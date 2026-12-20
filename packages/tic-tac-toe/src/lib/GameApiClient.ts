import type { GameRecord, TTTState, OpenGameInfo } from '#lib/game/types.js';
import {
    postNamedSeatCreate,
    fetchGameById,
    fetchOpenGames,
    postNamedSeatJoin,
    postJson
} from 'multiplayer-framework/shared';

export interface CreateGameResponse {
    gameId: string;
    roomCode?: string;
    playerSlotIndex: number;
    player: { slotIndex: number; name: string; color: string; isAI: boolean };
    gameState: TTTState;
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
        preferredSlot?: number
    ): Promise<{ success: boolean; player: { slotIndex: number; name: string }; game: GameRecord }> {
        return postNamedSeatJoin(
            gameId,
            playerName,
            typeof preferredSlot === 'number' ? { slotIndex: preferredSlot } : undefined
        );
    }

    async leave(playerSlotIndex: number): Promise<{ success: boolean }> {
        return postJson(`/api/game/${this.gameId}/leave`, { slotIndex: playerSlotIndex }, 'leave game');
    }

    async place(cell: number, playerSlotIndex: number): Promise<{ gameState: TTTState; status: string }> {
        return postJson(`/api/game/${this.gameId}/place`, { cell, playerSlotIndex }, 'place move');
    }
}
