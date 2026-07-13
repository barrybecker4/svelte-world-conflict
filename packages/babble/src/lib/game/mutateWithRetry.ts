import { VersionConflictError, type GameStorage } from '$lib/server/GameStorage';
import { applyExchange, applyPass, applyPlace, applyTurnTimeoutPass } from './play';
import type { GameRecord, PlacementTile } from './types';

const DEFAULT_MAX_ATTEMPTS = 5;

export type MutateOutcome =
    | { kind: 'success'; game: GameRecord }
    | { kind: 'rejected'; reason: string; invalidWords?: string[] }
    | { kind: 'error'; status: number; error: string };

async function mutateWithRetry(
    storage: Pick<GameStorage, 'getGame' | 'saveGame'>,
    gameId: string,
    apply: (game: GameRecord, now: number) => { ok: true } | { ok: false; reason: string; invalidWords?: string[] },
    maxAttempts = DEFAULT_MAX_ATTEMPTS
): Promise<MutateOutcome> {
    let lastConflict: VersionConflictError | null = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const game = await storage.getGame(gameId);
        if (!game) return { kind: 'error', status: 404, error: 'Game not found' };

        const now = Date.now();
        applyTurnTimeoutPass(game, now);

        if (game.status === 'COMPLETED') {
            // Timeout may have completed the game; still save if version allows
        }

        const result = apply(game, now);
        if (!result.ok) {
            return { kind: 'rejected', reason: result.reason, invalidWords: result.invalidWords };
        }

        const expectedLastUpdateAt = game.lastUpdateAt;
        try {
            await storage.saveGame(game, expectedLastUpdateAt);
            return { kind: 'success', game };
        } catch (e) {
            if (e instanceof VersionConflictError) {
                lastConflict = e;
                continue;
            }
            throw e;
        }
    }

    return {
        kind: 'error',
        status: 409,
        error: lastConflict?.message ?? 'Game was modified by another request. Please retry.'
    };
}

export function placeWithRetry(
    storage: Pick<GameStorage, 'getGame' | 'saveGame'>,
    gameId: string,
    slot: number,
    placements: PlacementTile[]
): Promise<MutateOutcome> {
    return mutateWithRetry(storage, gameId, (game, now) => {
        const r = applyPlace(game, slot, placements, now);
        return r.ok ? { ok: true } : { ok: false, reason: r.reason, invalidWords: r.invalidWords };
    });
}

export function passWithRetry(
    storage: Pick<GameStorage, 'getGame' | 'saveGame'>,
    gameId: string,
    slot: number
): Promise<MutateOutcome> {
    return mutateWithRetry(storage, gameId, (game, now) => {
        const r = applyPass(game, slot, now);
        return r.ok ? { ok: true } : { ok: false, reason: r.reason };
    });
}

export function exchangeWithRetry(
    storage: Pick<GameStorage, 'getGame' | 'saveGame'>,
    gameId: string,
    slot: number,
    tileIds: string[]
): Promise<MutateOutcome> {
    return mutateWithRetry(storage, gameId, (game, now) => {
        const r = applyExchange(game, slot, tileIds, now);
        return r.ok ? { ok: true } : { ok: false, reason: r.reason };
    });
}
