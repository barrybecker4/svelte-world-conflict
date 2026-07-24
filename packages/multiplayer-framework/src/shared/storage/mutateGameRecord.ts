import { isPendingVersionConflict, VersionConflictError } from '../pending/version';

export type MutateGameRecordLike = {
    lastUpdateAt?: number;
};

export type MutateGameRecordStorage<TGame extends MutateGameRecordLike> = {
    loadGame(gameId: string): Promise<TGame | null>;
    saveGame(game: TGame, expectedLastUpdateAt?: number): Promise<void>;
};

/**
 * Apply result for one OCC attempt.
 * - `ok: true` — mutation applied in memory; helper will save with expected version
 * - `ok: false` + `reason` — domain rejection (no save, no retry)
 * - `ok: false` + `status` — hard abort (no save, no retry)
 */
export type MutateApplyResult<TData = undefined> =
    | { ok: true; data?: TData }
    | { ok: false; reason: string; details?: Record<string, unknown> }
    | { ok: false; status: number; error: string };

export type MutateGameRecordOutcome<TGame, TData = undefined> =
    | { kind: 'success'; game: TGame; data: TData }
    | { kind: 'rejected'; reason: string; details?: Record<string, unknown> }
    | {
          kind: 'error';
          status: number;
          error: string;
          expectedLastUpdateAt?: number;
          actualLastUpdateAt?: number;
      };

export type MutateGameRecordWithRetryOptions<TGame extends MutateGameRecordLike, TData = undefined> = {
    storage: MutateGameRecordStorage<TGame>;
    gameId: string;
    apply: (game: TGame, now: number) => MutateApplyResult<TData>;
    /** After load, before version capture / apply (e.g. turn timeout). */
    prepare?: (game: TGame, now: number) => void;
    maxAttempts?: number;
    notFoundError?: string;
};

const DEFAULT_MAX_ATTEMPTS = 5;

function isAbortResult(
    result: MutateApplyResult<unknown>
): result is { ok: false; status: number; error: string } {
    return result.ok === false && 'status' in result && typeof result.status === 'number';
}

/**
 * Load → prepare → apply → save(expectedLastUpdateAt) with retries on version conflict.
 * Domain rejections and hard aborts do not retry.
 */
export async function mutateGameRecordWithRetry<
    TGame extends MutateGameRecordLike,
    TData = undefined
>(
    options: MutateGameRecordWithRetryOptions<TGame, TData>
): Promise<MutateGameRecordOutcome<TGame, TData>> {
    const {
        storage,
        gameId,
        apply,
        prepare,
        maxAttempts = DEFAULT_MAX_ATTEMPTS,
        notFoundError = 'Game not found'
    } = options;

    let lastConflict: VersionConflictError | null = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const game = await storage.loadGame(gameId);
        if (!game) {
            return { kind: 'error', status: 404, error: notFoundError };
        }

        const now = Date.now();
        const expectedLastUpdateAt = game.lastUpdateAt ?? 0;
        prepare?.(game, now);

        const result = apply(game, now);
        if (!result.ok) {
            if (isAbortResult(result)) {
                return { kind: 'error', status: result.status, error: result.error };
            }
            return {
                kind: 'rejected',
                reason: result.reason,
                details: result.details
            };
        }

        try {
            await storage.saveGame(game, expectedLastUpdateAt);
            return {
                kind: 'success',
                game,
                data: (result.data as TData) ?? (undefined as TData)
            };
        } catch (error) {
            if (isPendingVersionConflict(error) && error instanceof VersionConflictError) {
                lastConflict = error;
                continue;
            }
            throw error;
        }
    }

    return {
        kind: 'error',
        status: 409,
        error: lastConflict?.message ?? 'Game was modified by another request. Please retry.',
        expectedLastUpdateAt: lastConflict?.expectedLastUpdateAt,
        actualLastUpdateAt: lastConflict?.actualLastUpdateAt
    };
}
