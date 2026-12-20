import type { ColorIndex, GameOptions, GameRecord, OpenGameInfo, AiDifficulty } from '#lib/game/types.js';
import { fetchOpenGames, postNamedSeatJoin, postJson, postRematch } from 'multiplayer-framework/shared';

export type CreateGameSeat =
    | { kind: 'human'; name: string }
    | { kind: 'open' }
    | { kind: 'ai'; difficulty: AiDifficulty };

export interface CreateGameResponse {
    gameId: string;
    roomCode?: string;
    playerSlotIndex: number;
    player: { slotIndex: number; name: string; color: string; isAI: boolean };
    game: GameRecord;
}

export class GameApiClient {
    constructor(private gameId: string) {}

    async getGameState(slot?: number | null): Promise<GameRecord> {
        const q = slot === null || slot === undefined ? '' : `?slot=${slot}`;
        const res = await fetch(`/api/game/${this.gameId}${q}`);
        if (!res.ok) throw new Error(`Failed to load game: ${res.status}`);
        return res.json();
    }

    static async createGame(
        seats: CreateGameSeat[],
        masterSlotIndex: number,
        options: Partial<GameOptions>
    ): Promise<CreateGameResponse> {
        return postJson('/api/game/new', { seats, masterSlotIndex, options }, 'create game');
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

    async leave(playerSlotIndex: number): Promise<{ success: boolean }> {
        return postJson(`/api/game/${this.gameId}/leave`, { slotIndex: playerSlotIndex }, 'leave game');
    }

    async start(
        playerSlotIndex: number,
        options?: { startAnyway?: boolean }
    ): Promise<{ game: GameRecord }> {
        return postJson(
            `/api/game/${this.gameId}/start`,
            {
                playerSlotIndex,
                ...(options?.startAnyway === true ? { startAnyway: true } : {})
            },
            'start game'
        );
    }

    async lock(playerSlotIndex: number, pegs: ColorIndex[]): Promise<{ game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/lock`, { playerSlotIndex, pegs }, 'lock secret');
    }

    async guess(playerSlotIndex: number, pegs: ColorIndex[]): Promise<{ game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/guess`, { playerSlotIndex, pegs }, 'submit guess');
    }

    async score(playerSlotIndex: number, guesserSlot: number): Promise<{ game: GameRecord }> {
        return postJson(
            `/api/game/${this.gameId}/score`,
            { playerSlotIndex, guesserSlot },
            'score guess'
        );
    }

    async tick(playerSlotIndex?: number | null): Promise<{ game: GameRecord }> {
        return postJson(
            `/api/game/${this.gameId}/tick`,
            { playerSlotIndex: playerSlotIndex ?? undefined },
            'tick'
        );
    }

    async resign(playerSlotIndex: number): Promise<{ success: boolean; game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/resign`, { playerSlotIndex }, 'resign');
    }

    async rematch(playerSlotIndex: number): Promise<{
        rematchGameId: string;
        game: GameRecord;
        created: boolean;
    }> {
        return postRematch<GameRecord>(this.gameId, playerSlotIndex);
    }
}
