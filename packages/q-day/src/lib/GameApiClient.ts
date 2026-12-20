import type { GameRecord, QDayState, OpenGameInfo } from '#lib/game/types.js';
import type { CoopAction } from '#lib/core/coop/types.js';
import type { Difficulty } from '#lib/core/coop/difficulty.js';
import {
    fetchOpenGames,
    postNamedSeatCreate,
    postNamedSeatJoin,
    postJson,
    postRematch
} from 'multiplayer-framework/shared';

export interface CreateGameResponse {
    gameId: string;
    roomCode?: string;
    playerSlotIndex: number;
    player: { slotIndex: number; name: string; color: string; isAI: boolean };
    gameState: QDayState;
}

export interface OpenGamesResponse {
    games: OpenGameInfo[];
}

export class GameApiClient {
    constructor(private gameId: string) {}

    async getGameState(slot?: number | null): Promise<GameRecord> {
        const q = slot === null || slot === undefined ? '' : `?forSlot=${slot}`;
        const res = await fetch(`/api/game/${this.gameId}${q}`);
        if (!res.ok) throw new Error(`Failed to load game: ${res.status}`);
        return res.json();
    }

    static async createGame(
        playerName: string,
        maxPlayers?: number,
        options?: { difficulty?: Difficulty }
    ): Promise<CreateGameResponse> {
        return postNamedSeatCreate({
            playerName,
            maxPlayers,
            ...(options?.difficulty ? { difficulty: options.difficulty } : {})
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

    async start(
        playerSlotIndex: number,
        options?: { startAnyway?: boolean }
    ): Promise<{ success: boolean; game: GameRecord }> {
        return postJson(
            `/api/game/${this.gameId}/start`,
            {
                playerSlotIndex,
                ...(options?.startAnyway === true ? { startAnyway: true } : {})
            },
            'start game'
        );
    }

    async moveSeat(playerSlotIndex: number, targetSlotIndex: number): Promise<{ success: boolean; game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/seat`, { playerSlotIndex, targetSlotIndex }, 'move seat');
    }

    async leave(playerSlotIndex: number): Promise<{ success: boolean }> {
        return postJson(`/api/game/${this.gameId}/leave`, { slotIndex: playerSlotIndex }, 'leave game');
    }

    async action(action: CoopAction, seatIndex: number): Promise<{ success: boolean; game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/action`, { action, seatIndex }, 'apply action');
    }

    async rematch(playerSlotIndex: number): Promise<{
        rematchGameId: string;
        game: GameRecord;
        created: boolean;
    }> {
        return postRematch<GameRecord>(this.gameId, playerSlotIndex);
    }
}
