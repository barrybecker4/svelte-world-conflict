import type { AiDifficulty, CSCState, GameRecord, OpenGameInfo, PieceType } from '#lib/game/types.js';
import {
    postNamedSeatCreate,
    fetchGameById,
    fetchOpenGames,
    postNamedSeatJoin,
    postJson,
    postRematch,
    postRematchArrive
} from 'multiplayer-framework/shared';

export type CreateGameSeat =
    | { kind: 'human'; name: string }
    | { kind: 'open' }
    | { kind: 'ai'; difficulty: AiDifficulty };

export interface CreateGameResponse {
    gameId: string;
    roomCode?: string;
    playerSlotIndex: number;
    player: { slotIndex: number; name: string; color: string; isAI: boolean; aiDifficulty?: AiDifficulty };
    gameState: CSCState;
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
        options?: { slotIndex?: number }
    ): Promise<{ success: boolean; player: { slotIndex: number; name: string }; game: GameRecord }> {
        return postNamedSeatJoin(gameId, playerName, options);
    }

    async leave(playerSlotIndex: number): Promise<{ success: boolean }> {
        return postJson(`/api/game/${this.gameId}/leave`, { slotIndex: playerSlotIndex }, 'leave game');
    }

    async move(
        from: [number, number],
        to: [number, number],
        playerSlotIndex: number
    ): Promise<{ gameState: CSCState; status: string }> {
        return postJson(`/api/game/${this.gameId}/move`, { from, to, playerSlotIndex }, 'move');
    }

    async castle(
        side: 'kingside' | 'queenside',
        playerSlotIndex: number
    ): Promise<{ gameState: CSCState; status: string }> {
        return postJson(`/api/game/${this.gameId}/move`, { castle: { side }, playerSlotIndex }, 'castle');
    }

    async drop(
        pieceType: PieceType,
        to: [number, number],
        playerSlotIndex: number
    ): Promise<{ gameState: CSCState; status: string }> {
        return postJson(`/api/game/${this.gameId}/drop`, { pieceType, to, playerSlotIndex }, 'drop');
    }

    async pawnReplace(pieceType: PieceType, playerSlotIndex: number): Promise<{ gameState: CSCState; status: string }> {
        return postJson(
            `/api/game/${this.gameId}/pawn-replace`,
            { pieceType, playerSlotIndex },
            'pawn replace'
        );
    }

    async resign(playerSlotIndex: number): Promise<{ gameState: CSCState; status: string }> {
        return postJson(`/api/game/${this.gameId}/resign`, { playerSlotIndex }, 'resign');
    }

    async rematch(playerSlotIndex: number): Promise<{ rematchGameId: string; game: GameRecord; created: boolean }> {
        return postRematch(this.gameId, playerSlotIndex);
    }

    async arrive(playerSlotIndex: number): Promise<{ started: boolean; game: GameRecord }> {
        return postRematchArrive(this.gameId, playerSlotIndex);
    }
}
