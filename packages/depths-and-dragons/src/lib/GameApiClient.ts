import type { GameRecord, PlayerSetup, GameDifficulty } from '@dnd/game-core/types';

const API_TIMEOUT_MS = 12000;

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
        const res = await fetch('/api/game/new', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        if (!res.ok) {
            const err = await parseErrorBody(res);
            throw new Error(err.error ?? 'Failed to create game');
        }
        return parseJson(res);
    }

    static async getGameState(gameId: string, forSlot?: number): Promise<GameRecord> {
        const q = forSlot != null ? `?forSlot=${forSlot}` : '';
        const res = await fetch(`/api/game/${gameId}${q}`, {
            cache: 'no-store',
            signal: timeoutSignal(API_TIMEOUT_MS)
        });
        if (!res.ok) throw new Error('Failed to load game');
        const data = await parseJson<{ game?: GameRecord } | GameRecord>(res);
        return 'game' in data && data.game ? data.game : (data as GameRecord);
    }

    static async joinGame(
        gameId: string,
        playerSetup: PlayerSetup,
        slotIndex?: number,
        claimId?: string
    ): Promise<{ game: GameRecord; playerSlotIndex: number; claimId: string }> {
        const res = await fetch(`/api/game/${gameId}/join`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSetup, slotIndex, claimId })
        });
        if (!res.ok) {
            const err = await parseErrorBody(res);
            throw new Error(err.error ?? 'Failed to join');
        }
        return parseJson(res);
    }

    static async startGame(
        gameId: string,
        hostSlotIndex: number,
        claimId: string
    ): Promise<GameRecord> {
        const res = await fetch(`/api/game/${gameId}/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ hostSlotIndex, claimId })
        });
        if (!res.ok) {
            const err = await parseErrorBody(res);
            throw new Error(err.error ?? 'Failed to start');
        }
        const data = await parseJson<{ game: GameRecord }>(res);
        return data.game;
    }

    static async pauseGame(gameId: string, playerSlot: number, claimId: string): Promise<void> {
        const res = await fetch(`/api/game/${gameId}/pause`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSlot, claimId })
        });
        if (!res.ok) {
            const err = await parseErrorBody(res);
            throw new Error(err.error ?? 'Failed to pause');
        }
    }

    static async resumeGame(gameId: string): Promise<GameRecord> {
        const res = await fetch(`/api/game/${gameId}/resume`, { method: 'POST' });
        if (!res.ok) throw new Error('Failed to resume');
        const data = await parseJson<{ game: GameRecord }>(res);
        return data.game;
    }

    static async splitParty(
        gameId: string,
        playerSlot: number,
        takeSlots: number[],
        claimId: string
    ): Promise<GameRecord> {
        const res = await fetch(`/api/game/${gameId}/party/split`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSlot, takeSlots, claimId })
        });
        if (!res.ok) {
            const err = await parseErrorBody(res);
            throw new Error(err.error ?? 'Failed to split party');
        }
        const data = await parseJson<{ game: GameRecord }>(res);
        return data.game;
    }

    static async mergeParty(
        gameId: string,
        playerSlot: number,
        withGroupId: string,
        claimId: string
    ): Promise<GameRecord> {
        const res = await fetch(`/api/game/${gameId}/party/merge`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSlot, withGroupId, claimId })
        });
        if (!res.ok) {
            const err = await parseErrorBody(res);
            throw new Error(err.error ?? 'Failed to merge groups');
        }
        const data = await parseJson<{ game: GameRecord }>(res);
        return data.game;
    }

    static async mergeAllParty(
        gameId: string,
        playerSlot: number,
        claimId: string
    ): Promise<GameRecord> {
        const res = await fetch(`/api/game/${gameId}/party/merge-all`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerSlot, claimId })
        });
        if (!res.ok) {
            const err = await parseErrorBody(res);
            throw new Error(err.error ?? 'Failed to regroup party');
        }
        const data = await parseJson<{ game: GameRecord }>(res);
        return data.game;
    }

    static async claimPlayerSlot(
        gameId: string,
        slotIndex: number,
        claimId: string
    ): Promise<{ game: GameRecord; playerSlotIndex: number; claimId: string }> {
        const maxAttempts = 4;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
            const res = await fetch(`/api/game/${gameId}/claim-slot`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slotIndex, claimId }),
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
                return data as { game: GameRecord; playerSlotIndex: number; claimId: string };
            }
            if (res.status === 409 && data.retryable && attempt < maxAttempts - 1) {
                await new Promise((r) => setTimeout(r, 50 * (attempt + 1)));
                continue;
            }
            throw new Error(data.error ?? 'Failed to claim adventurer');
        }
        throw new Error('Failed to claim adventurer');
    }

    static async listOpenGames(): Promise<{ games: unknown[] }> {
        const res = await fetch('/api/games/open');
        if (!res.ok) return { games: [] };
        return parseJson(res);
    }
}
