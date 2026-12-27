import type { ContentRating, GameDuration, GameRecord, OpenGameInfo, Reply, VerdictVote } from '#lib/game/types.js';
import {
    postNamedSeatCreate,
    fetchNamedSeatGameState,
    fetchOpenGames,
    postNamedSeatJoin,
    postJson,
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
    player: { slotIndex: number; name: string; color: string; isAI: boolean };
    game: GameRecord;
}

export class GameApiClient {
    constructor(private gameId: string) {}

    async getGameState(forSlot: number | null = null): Promise<GameRecord> {
        return fetchNamedSeatGameState(this.gameId, forSlot);
    }

    static async createGame(
        playerName: string,
        opts?: {
            maxPlayers?: number;
            ratings?: ContentRating[];
            ratingCap?: ContentRating;
            tagFilter?: string[];
            timersEnabled?: boolean;
            timeLimitMinutes?: number;
            gameDuration?: GameDuration;
        }
    ): Promise<CreateGameResponse> {
        return postNamedSeatCreate({
            playerName,
            maxPlayers: opts?.maxPlayers,
            ratings: opts?.ratings,
            ratingCap: opts?.ratingCap,
            tagFilter: opts?.tagFilter,
            timersEnabled: opts?.timersEnabled,
            timeLimitMinutes: opts?.timeLimitMinutes,
            gameDuration: opts?.gameDuration
        }) as Promise<CreateGameResponse>;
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

    async start(playerSlotIndex: number): Promise<{ game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/start`, { playerSlotIndex }, 'start game');
    }

    async ask(
        playerSlotIndex: number,
        dilemmaId: string,
        answeringSlot: number,
        embellishment?: string
    ): Promise<{ game: GameRecord }> {
        return postJson(
            `/api/game/${this.gameId}/ask`,
            { playerSlotIndex, dilemmaId, answeringSlot, embellishment },
            'ask'
        );
    }

    async answer(playerSlotIndex: number, answer: Reply, dependsReason?: string): Promise<{ game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/answer`, { playerSlotIndex, answer, dependsReason }, 'answer');
    }

    async passChallenge(playerSlotIndex: number): Promise<{ game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/pass-challenge`, { playerSlotIndex }, 'pass challenge');
    }

    async continueTurn(playerSlotIndex: number): Promise<{ game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/continue`, { playerSlotIndex }, 'continue');
    }

    async challenge(playerSlotIndex: number, reason: string): Promise<{ game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/challenge`, { playerSlotIndex, reason }, 'challenge');
    }

    async defense(playerSlotIndex: number, text: string): Promise<{ game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/defense`, { playerSlotIndex, text }, 'defense');
    }

    async rebuttal(playerSlotIndex: number, text: string): Promise<{ game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/rebuttal`, { playerSlotIndex, text }, 'rebuttal');
    }

    async vote(playerSlotIndex: number, vote: VerdictVote): Promise<{ game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/vote`, { playerSlotIndex, vote }, 'vote');
    }

    async giveCard(playerSlotIndex: number, dilemmaId: string): Promise<{ game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/give-card`, { playerSlotIndex, dilemmaId }, 'give card');
    }

    async hostAdvance(playerSlotIndex: number): Promise<{ game: GameRecord }> {
        return postJson(`/api/game/${this.gameId}/host/advance`, { playerSlotIndex }, 'host advance');
    }

    async rematch(playerSlotIndex: number): Promise<RematchResponse> {
        return postRematch(this.gameId, playerSlotIndex);
    }

    async arrive(playerSlotIndex: number): Promise<{ started: boolean; game: GameRecord }> {
        return postRematchArrive(this.gameId, playerSlotIndex);
    }
}
