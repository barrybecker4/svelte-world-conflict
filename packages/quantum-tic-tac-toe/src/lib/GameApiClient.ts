import type { AiDifficulty, GameRecord, QuantumTTTState, OpenGameInfo } from '#lib/game/types.js';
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

export type RematchResponse = {
    rematchGameId: string;
    game: GameRecord;
    created: boolean;
};

export type CreateGameSeat =
    | { kind: 'human'; name: string }
    | { kind: 'open' }
    | { kind: 'ai'; difficulty: AiDifficulty };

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
