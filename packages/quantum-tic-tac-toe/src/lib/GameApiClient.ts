import type { AiDifficulty, GameRecord, QuantumTTTState, OpenGameInfo } from '$lib/game/types';

export type CreateGameSeat =
    | { kind: 'human'; name: string }
    | { kind: 'open' }
    | { kind: 'ai'; difficulty: AiDifficulty };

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
        const res = await fetch(`/api/game/${this.gameId}`);
        return handleResponse(res, 'load game');
    }

    static async createGame(seats: CreateGameSeat[]): Promise<CreateGameResponse> {
        const res = await fetch('/api/game/new', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ seats })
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
        playerName: string,
        _preferredSlot?: number
    ): Promise<{ success: boolean; player: { slotIndex: number; name: string }; game: GameRecord }> {
        const res = await fetch(`/api/game/${gameId}/join`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerName })
        });
        return handleResponse(res, 'join game');
    }

    async spookyMove(
        a: number,
        b: number,
        playerSlotIndex: number
    ): Promise<{ gameState: QuantumTTTState; status: string }> {
        const res = await fetch(`/api/game/${this.gameId}/move`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ a, b, playerSlotIndex })
        });
        return handleResponse(res, 'place linked pair');
    }

    async collapseChoice(
        optionIndex: 0 | 1,
        playerSlotIndex: number
    ): Promise<{ gameState: QuantumTTTState; status: string }> {
        const res = await fetch(`/api/game/${this.gameId}/collapse`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ optionIndex, playerSlotIndex })
        });
        return handleResponse(res, 'resolve loop');
    }

    async resign(playerSlotIndex: number): Promise<{ gameState: QuantumTTTState; status: string }> {
        const res = await fetch(`/api/game/${this.gameId}/resign`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSlotIndex })
        });
        return handleResponse(res, 'resign');
    }
}
