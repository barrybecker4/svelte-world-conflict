import type { AiDifficulty, GameRecord, QuantumTTTState, OpenGameInfo } from '$lib/game/types';
import {
    postNamedSeatCreate,
    fetchGameById,
    fetchOpenGames,
    postNamedSeatJoin,
    postJson
} from 'multiplayer-framework/shared';

export type CreateGameSeat =
    | { kind: 'human'; name: string }
    | { kind: 'open' }
    | { kind: 'ai'; difficulty: AiDifficulty };

export interface CreateGameResponse {
    gameId: string;
    playerSlotIndex: number;
    player: {
        slotIndex: number;
        name: string;
        color: string;
        isAI: boolean;
        aiDifficulty?: AiDifficulty;
    };
    gameState: QuantumTTTState;
}

export interface OpenGamesResponse {
    games: OpenGameInfo[];
}

export class GameApiClient {
    constructor(private gameId: string) {}

    async getGameState(): Promise<GameRecord> {
        return fetchGameById(this.gameId);
    }

    static async createGame(seats: CreateGameSeat[]): Promise<CreateGameResponse> {
        return postNamedSeatCreate({ seats });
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

    async spookyMove(
        a: number,
        b: number,
        playerSlotIndex: number
    ): Promise<{ gameState: QuantumTTTState; status: string }> {
        return postJson(`/api/game/${this.gameId}/move`, { a, b, playerSlotIndex }, 'place linked pair');
    }

    async collapseChoice(
        optionIndex: 0 | 1,
        playerSlotIndex: number
    ): Promise<{ gameState: QuantumTTTState; status: string }> {
        return postJson(
            `/api/game/${this.gameId}/collapse`,
            { optionIndex, playerSlotIndex },
            'resolve loop'
        );
    }

    async resign(playerSlotIndex: number): Promise<{ gameState: QuantumTTTState; status: string }> {
        return postJson(`/api/game/${this.gameId}/resign`, { playerSlotIndex }, 'resign');
    }
}
