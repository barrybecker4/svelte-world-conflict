import type { GameRecord, OpenGameInfo, PlacementTile } from '$lib/game/types';
import type { PlayMode } from '$lib/game/constants';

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

export interface ActionResponse {
    ok: boolean;
    reason?: string;
    invalidWords?: string[];
    game?: GameRecord;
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
        opts?: {
            maxPlayers?: number;
            playMode?: PlayMode;
            hintsEnabled?: boolean;
            turnSeconds?: number | null;
        }
    ): Promise<CreateGameResponse> {
        const res = await fetch('/api/game/new', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                playerName,
                maxPlayers: opts?.maxPlayers,
                playMode: opts?.playMode,
                hintsEnabled: opts?.hintsEnabled,
                turnSeconds: opts?.turnSeconds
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

    async place(body: {
        playerSlotIndex: number;
        placements: PlacementTile[];
    }): Promise<ActionResponse> {
        const res = await fetch(`/api/game/${this.gameId}/place`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        if (res.status === 409) {
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(data.error ?? 'Version conflict');
        }
        return handleResponse(res, 'place tiles');
    }

    async pass(body: { playerSlotIndex: number }): Promise<ActionResponse> {
        const res = await fetch(`/api/game/${this.gameId}/pass`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        return handleResponse(res, 'pass');
    }

    async exchange(body: { playerSlotIndex: number; tileIds: string[] }): Promise<ActionResponse> {
        const res = await fetch(`/api/game/${this.gameId}/exchange`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        return handleResponse(res, 'exchange');
    }
}
