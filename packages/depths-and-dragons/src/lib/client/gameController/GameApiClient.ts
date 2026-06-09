import type { GameRecord, PlayerSetup, GameDifficulty } from '@dnd/game-core/types';

const API_TIMEOUT_MS = 12000;
const JSON_HEADERS = { 'Content-Type': 'application/json' };

function timeoutSignal(ms: number): AbortSignal | undefined {
    if (typeof AbortSignal === 'undefined' || typeof AbortSignal.timeout !== 'function') {
        return undefined;
    }
    return AbortSignal.timeout(ms);
}

async function parseJson<T>(res: Response): Promise<T> {
    return res.json() as Promise<T>;
}

async function parseErrorBody(res: Response): Promise<{ error?: string }> {
    return parseJson<{ error?: string }>(res).catch(() => ({}));
}

async function handleResponse<T>(res: Response, operation: string): Promise<T> {
    if (!res.ok) {
        const err = await parseErrorBody(res);
        throw new Error(err.error ?? `Failed to ${operation}`);
    }
    return parseJson<T>(res);
}

async function postJson<T>(
    url: string,
    body: unknown,
    operation: string,
    init?: RequestInit
): Promise<T> {
    const res = await fetch(url, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
        ...init
    });
    return handleResponse<T>(res, operation);
}

async function getJson<T>(url: string, operation: string, init?: RequestInit): Promise<T> {
    const res = await fetch(url, { cache: 'no-store', ...init });
    return handleResponse<T>(res, operation);
}

async function postJsonForGame(url: string, body: unknown, operation: string): Promise<GameRecord> {
    const data = await postJson<{ game: GameRecord }>(url, body, operation);
    if (!data.game) throw new Error(`Failed to ${operation}`);
    return data.game;
}

type ClaimSlotResponse = { game: GameRecord; playerSlotIndex: number; claimId: string };

async function postJsonRetry409(
    url: string,
    body: unknown,
    operation: string
): Promise<ClaimSlotResponse> {
    const maxAttempts = 4;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const res = await fetch(url, {
            method: 'POST',
            headers: JSON_HEADERS,
            body: JSON.stringify(body),
            signal: timeoutSignal(API_TIMEOUT_MS)
        });
        const data = (await res.json().catch(() => ({}))) as {
            error?: string;
            retryable?: boolean;
            game?: GameRecord;
            playerSlotIndex?: number;
            claimId?: string;
        };
        if (res.ok) {
            return data as ClaimSlotResponse;
        }
        if (res.status === 409 && data.retryable && attempt < maxAttempts - 1) {
            await new Promise((r) => setTimeout(r, 50 * (attempt + 1)));
            continue;
        }
        throw new Error(data.error ?? `Failed to ${operation}`);
    }
    throw new Error(`Failed to ${operation}`);
}

export class GameApiClient {
    static async createGame(body: {
        playerName: string;
        playerSetup: PlayerSetup;
        maxPlayers?: number;
        scenarioId?: string;
        claimId?: string;
        consistentSceneImages?: boolean;
        largeSceneImages?: boolean;
        difficulty?: GameDifficulty;
        narrativeModel?: string;
    }): Promise<{
        gameId: string;
        playerSlotIndex: number;
        claimId: string;
        game: GameRecord;
    }> {
        return postJson('/api/game/new', body, 'create game');
    }

    static async getGameState(gameId: string, forSlot?: number): Promise<GameRecord> {
        const q = forSlot != null ? `?forSlot=${forSlot}` : '';
        const data = await getJson<{ game: GameRecord }>(`/api/game/${gameId}${q}`, 'load game', {
            signal: timeoutSignal(API_TIMEOUT_MS)
        });
        if (!data.game) throw new Error('Failed to load game');
        return data.game;
    }

    static async joinGame(
        gameId: string,
        playerSetup: PlayerSetup,
        slotIndex?: number,
        claimId?: string
    ): Promise<{ game: GameRecord; playerSlotIndex: number; claimId: string }> {
        return postJson(`/api/game/${gameId}/join`, { playerSetup, slotIndex, claimId }, 'join');
    }

    static async startGame(
        gameId: string,
        hostSlotIndex: number,
        claimId: string
    ): Promise<GameRecord> {
        return postJsonForGame(
            `/api/game/${gameId}/start`,
            { hostSlotIndex, claimId },
            'start'
        );
    }

    static async pauseGame(gameId: string, playerSlot: number, claimId: string): Promise<void> {
        await postJson(`/api/game/${gameId}/pause`, { playerSlot, claimId }, 'pause');
    }

    static async resumeGame(gameId: string): Promise<GameRecord> {
        return postJsonForGame(`/api/game/${gameId}/resume`, {}, 'resume');
    }

    static async splitParty(
        gameId: string,
        playerSlot: number,
        takeSlots: number[],
        claimId: string
    ): Promise<GameRecord> {
        return postJsonForGame(
            `/api/game/${gameId}/party/split`,
            { playerSlot, takeSlots, claimId },
            'split party'
        );
    }

    static async mergeParty(
        gameId: string,
        playerSlot: number,
        withGroupId: string,
        claimId: string
    ): Promise<GameRecord> {
        return postJsonForGame(
            `/api/game/${gameId}/party/merge`,
            { playerSlot, withGroupId, claimId },
            'merge groups'
        );
    }

    static async mergeAllParty(
        gameId: string,
        playerSlot: number,
        claimId: string
    ): Promise<GameRecord> {
        return postJsonForGame(
            `/api/game/${gameId}/party/merge-all`,
            { playerSlot, claimId },
            'regroup party'
        );
    }

    static async claimPlayerSlot(
        gameId: string,
        slotIndex: number,
        claimId: string
    ): Promise<ClaimSlotResponse> {
        return postJsonRetry409(
            `/api/game/${gameId}/claim-slot`,
            { slotIndex, claimId },
            'claim adventurer'
        );
    }

    static async listOpenGames(): Promise<{ games: unknown[] }> {
        return getJson('/api/games/open', 'load open games');
    }
}
