import type {
    EndCondition,
    FirstToNTarget,
    GameRecord,
    HintLevel,
    OpenGameInfo,
    TimedSeconds
} from '#lib/game/types.js';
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

export interface ClaimResponse {
    ok: boolean;
    reason?: string;
    pointsDelta?: number;
    game?: GameRecord;
}

export interface CreateGameOpts {
    maxPlayers?: number;
    endCondition?: EndCondition;
    timedSeconds?: TimedSeconds;
    firstToN?: FirstToNTarget;
    hintLevel?: HintLevel;
}

export interface RematchResponse {
    rematchGameId: string;
    game: GameRecord;
    created: boolean;
}

export interface ExpireResponse {
    ok: boolean;
    completed: boolean;
    game?: GameRecord;
}

export class GameApiClient {
    constructor(private gameId: string) {}

    async getGameState(forSlot: number | null): Promise<GameRecord> {
        return fetchNamedSeatGameState(this.gameId, forSlot);
    }

    static async createGame(playerName: string, opts?: CreateGameOpts): Promise<CreateGameResponse> {
        return postNamedSeatCreate({
            playerName,
            maxPlayers: opts?.maxPlayers,
            endCondition: opts?.endCondition,
            timedSeconds: opts?.timedSeconds,
            firstToN: opts?.firstToN,
            hintLevel: opts?.hintLevel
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

    async leave(playerSlotIndex: number): Promise<{ success: boolean }> {
        return postJson(`/api/game/${this.gameId}/leave`, { slotIndex: playerSlotIndex }, 'leave game');
    }

    async claim(body: { playerSlotIndex: number; cardIds: string[] }): Promise<ClaimResponse> {
        return postJsonRejectingConflict(`/api/game/${this.gameId}/claim`, body, 'claim match');
    }

    async expire(playerSlotIndex: number): Promise<ExpireResponse> {
        return postJsonRejectingConflict(`/api/game/${this.gameId}/expire`, { playerSlotIndex }, 'expire timed game');
    }

    async rematch(playerSlotIndex: number): Promise<RematchResponse> {
        return postRematch(this.gameId, playerSlotIndex);
    }

    async arrive(playerSlotIndex: number): Promise<{ started: boolean; game: GameRecord }> {
        return postRematchArrive(this.gameId, playerSlotIndex);
    }
}
