import type { GameRecord, OpenGameInfo, VoteChoice } from '$lib/game/types';
import type { ProposalKind } from '$lib/game/types';
import type { GameRosterSlot } from '$lib/game/initialState';

async function handleResponse<T>(res: Response, op: string): Promise<T> {
    if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? `Failed to ${op}`);
    }
    return res.json() as Promise<T>;
}

export interface CreateGameResponse {
    gameId: string;
    playerSlotIndex: number;
    player: { slotIndex: number; name: string; color: string; score: number };
    game: GameRecord;
}

export interface OpenGamesResponse {
    games: OpenGameInfo[];
}

export class GameApiClient {
    constructor(private gameId: string) {}

    async getGameState(): Promise<GameRecord> {
        const res = await fetch(`/api/game/${this.gameId}`);
        return handleResponse(res, 'load game');
    }

    static async createGame(
        playerName: string,
        options?: { maxPlayers?: number; roster?: GameRosterSlot[] }
    ): Promise<CreateGameResponse> {
        const body: Record<string, unknown> = { playerName };
        if (options?.roster) {
            body.roster = options.roster;
        } else if (options?.maxPlayers != null) {
            body.maxPlayers = options.maxPlayers;
        }
        const res = await fetch('/api/game/new', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        return handleResponse(res, 'create game');
    }

    static async getOpenGames(): Promise<OpenGameInfo[]> {
        const res = await fetch('/api/games/open');
        const data = await handleResponse<OpenGamesResponse>(res, 'load open games');
        return data.games;
    }

    static async joinGame(
        gameId: string,
        playerName: string
    ): Promise<{ success: boolean; player: { slotIndex: number; name: string }; game: GameRecord }> {
        const res = await fetch(`/api/game/${gameId}/join`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerName })
        });
        return handleResponse(res, 'join game');
    }

    async startGame(playerSlotIndex: number): Promise<{ game: GameRecord }> {
        const res = await fetch(`/api/game/${this.gameId}/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSlotIndex })
        });
        return handleResponse(res, 'start game');
    }

    async submitProposal(playerSlotIndex: number, title: string, kind: ProposalKind): Promise<{ game: GameRecord }> {
        const res = await fetch(`/api/game/${this.gameId}/proposal`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSlotIndex, title, kind })
        });
        return handleResponse(res, 'submit proposal');
    }

    async vote(playerSlotIndex: number, choice: VoteChoice): Promise<{ game: GameRecord }> {
        const res = await fetch(`/api/game/${this.gameId}/vote`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSlotIndex, choice })
        });
        return handleResponse(res, 'vote');
    }
}
