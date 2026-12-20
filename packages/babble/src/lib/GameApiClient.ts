import type { GameRecord, OpenGameInfo, PlacementTile } from '#lib/game/types.js';
import type { PlayMode } from '#lib/game/constants.js';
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

export type RematchResponse = {
    rematchGameId: string;
    game: GameRecord;
    created: boolean;
};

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

export interface ActionResponse {
    ok: boolean;
    reason?: string;
    invalidWords?: string[];
    game?: GameRecord;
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
            playMode?: PlayMode;
            hintsEnabled?: boolean;
            turnSeconds?: number | null;
        }
    ): Promise<CreateGameResponse> {
        return postNamedSeatCreate({
            playerName,
            maxPlayers: opts?.maxPlayers,
            playMode: opts?.playMode,
            hintsEnabled: opts?.hintsEnabled,
            turnSeconds: opts?.turnSeconds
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


    async place(body: {
        playerSlotIndex: number;
        placements: PlacementTile[];
    }): Promise<ActionResponse> {
        return postJsonRejectingConflict(`/api/game/${this.gameId}/place`, body, 'place tiles');
    }

    async pass(body: { playerSlotIndex: number }): Promise<ActionResponse> {
        return postJson(`/api/game/${this.gameId}/pass`, body, 'pass');
    }

    async exchange(body: { playerSlotIndex: number; tileIds: string[] }): Promise<ActionResponse> {
        return postJson(`/api/game/${this.gameId}/exchange`, body, 'exchange');
    }

    async rematch(playerSlotIndex: number): Promise<RematchResponse> {
        return postRematch(this.gameId, playerSlotIndex);
    }

    async arrive(playerSlotIndex: number): Promise<{ started: boolean; game: GameRecord }> {
        return postRematchArrive(this.gameId, playerSlotIndex);
    }
}
