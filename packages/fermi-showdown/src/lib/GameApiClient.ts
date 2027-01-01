import type { Difficulty, GameRecord, OpenGameInfo } from '#lib/game/types.js';
import {
    postNamedSeatCreate,
    fetchNamedSeatGameState,
    fetchOpenGames,
    postNamedSeatJoin,
    postJson,
    postJsonRejectingConflict,
    postNamedSeatStart,
    postRematch,
    postRematchArrive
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

export class GameApiClient {
    constructor(private gameId: string) {}

    async getGameState(forSlot: number | null): Promise<GameRecord> {
        return fetchNamedSeatGameState(this.gameId, forSlot);
    }

    static async createGame(
        playerName: string,
        opts?: { maxPlayers?: number; difficulty?: Difficulty; totalRounds?: number }
    ): Promise<CreateGameResponse> {
        return postNamedSeatCreate({
            playerName,
            maxPlayers: opts?.maxPlayers,
            difficulty: opts?.difficulty,
            totalRounds: opts?.totalRounds
        });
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


    async submit(body: {
        playerSlotIndex: number;
        guess: number;
        low: number;
        high: number;
        reasoning?: string;
    }): Promise<{ success: boolean; game: GameRecord }> {
        return postJsonRejectingConflict(`/api/game/${this.gameId}/submit`, body, 'submit answer');
    }

    async hostAdvance(playerSlotIndex: number): Promise<{ success: boolean; game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/host/advance`, { playerSlotIndex }, 'advance phase');
    }

    async revealDwellDone(playerSlotIndex: number): Promise<{ success: boolean; game: GameRecord }> {
        return postJsonRejectingConflict(
            `/api/game/${this.gameId}/reveal-dwell-done`,
            { playerSlotIndex },
            'continue after reveal'
        );
    }

    async readyToReveal(playerSlotIndex: number): Promise<{ success: boolean; game: GameRecord }> {
        return postJsonRejectingConflict(
            `/api/game/${this.gameId}/ready-to-reveal`,
            { playerSlotIndex },
            'ready to reveal'
        );
    }

    async rematch(playerSlotIndex: number): Promise<{ rematchGameId: string; game: GameRecord; created: boolean }> {
        return postRematch(this.gameId, playerSlotIndex);
    }

    async arrive(playerSlotIndex: number): Promise<{ started: boolean; game: GameRecord }> {
        return postRematchArrive(this.gameId, playerSlotIndex);
    }
}
