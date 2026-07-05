import type { Difficulty, GameRecord, OpenGameInfo } from '$lib/game/types';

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
    player: GameRecord['players'][0];
    game: GameRecord;
}

export interface OpenGamesResponse {
    games: OpenGameInfo[];
}

export class GameApiClient {
    constructor(private gameId: string) {}

    async getGameState(forSlot: number | null): Promise<GameRecord> {
        const q = forSlot === null ? '' : `?forSlot=${encodeURIComponent(String(forSlot))}`;
        const sep = q ? '&' : '?';
        const res = await fetch(`/api/game/${this.gameId}${q}${sep}_=${Date.now()}`, { cache: 'no-store' });
        return handleResponse(res, 'load game');
    }

    static async createGame(
        playerName: string,
        opts?: { maxPlayers?: number; difficulty?: Difficulty; totalRounds?: number }
    ): Promise<CreateGameResponse> {
        const res = await fetch('/api/game/new', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                playerName,
                maxPlayers: opts?.maxPlayers,
                difficulty: opts?.difficulty,
                totalRounds: opts?.totalRounds
            })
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

    async start(playerSlotIndex: number): Promise<{ success: boolean; game: GameRecord }> {
        const res = await fetch(`/api/game/${this.gameId}/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSlotIndex })
        });
        return handleResponse(res, 'start game');
    }

    async submit(body: {
        playerSlotIndex: number;
        guess: number;
        low: number;
        high: number;
        reasoning?: string;
    }): Promise<{ success: boolean; game: GameRecord }> {
        const res = await fetch(`/api/game/${this.gameId}/submit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        if (res.status === 409) {
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(data.error ?? 'Version conflict');
        }
        return handleResponse(res, 'submit answer');
    }

    async hostAdvance(playerSlotIndex: number): Promise<{ success: boolean; game: GameRecord }> {
        const res = await fetch(`/api/game/${this.gameId}/host/advance`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSlotIndex })
        });
        return handleResponse(res, 'advance phase');
    }

    async revealDwellDone(playerSlotIndex: number): Promise<{ success: boolean; game: GameRecord }> {
        const res = await fetch(`/api/game/${this.gameId}/reveal-dwell-done`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSlotIndex })
        });
        if (res.status === 409) {
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(data.error ?? 'Version conflict');
        }
        return handleResponse(res, 'done dwelling');
    }

    async readyToReveal(playerSlotIndex: number): Promise<{ success: boolean; game: GameRecord }> {
        const res = await fetch(`/api/game/${this.gameId}/ready-to-reveal`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSlotIndex })
        });
        if (res.status === 409) {
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(data.error ?? 'Version conflict');
        }
        return handleResponse(res, 'ready to reveal');
    }
}
