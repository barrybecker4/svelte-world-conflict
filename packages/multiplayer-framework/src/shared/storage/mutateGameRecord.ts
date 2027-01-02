import { isPendingVersionConflict, VersionConflictError } from '../pending/version';

/**
 * Optimistic Concurrency Control (OCC) for game-record mutations.
 *
 * Instead of locking a record for the whole request, callers load, mutate in
 * memory, then save with the `lastUpdateAt` observed at load. If another
 * writer saved first, storage throws {@link VersionConflictError} and
 * {@link mutateGameRecordWithRetry} reloads and retries.
 *
 * Version field: {@link MutateGameRecordLike.lastUpdateAt}.
 */

/** Game record shape required for OCC — version timestamp compared on save. */
export type MutateGameRecordLike = {
    /** Monotonic-ish version; captured at load and passed as `expectedLastUpdateAt` on save. */
    lastUpdateAt?: number;
};

export type MutateGameRecordStorage<TGame extends MutateGameRecordLike> = {
    loadGame(gameId: string): Promise<TGame | null>;
    /** When `expectedLastUpdateAt` is set, fail with VersionConflictError if the stored version differs. */
    saveGame(game: TGame, expectedLastUpdateAt?: number): Promise<void>;
};

/**
 * Result of one in-memory apply during an OCC attempt.
 * - `ok: true` — mutation applied; helper will save with the expected version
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
    /**
     * Delay before the next attempt after a version conflict.
     * Default 0 preserves prior eager-retry behavior for existing callers.
     */
    conflictRetryDelayMs?: number;
    notFoundError?: string;
};

const DEFAULT_MAX_ATTEMPTS = 5;

function isAbortResult(
    result: MutateApplyResult<unknown>
): result is { ok: false; status: number; error: string } {
    return result.ok === false && 'status' in result && typeof result.status === 'number';
}

function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * OCC mutate: load → prepare → apply → save(expectedLastUpdateAt), retrying on version conflict.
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
        conflictRetryDelayMs = 0,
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
                if (attempt + 1 < maxAttempts && conflictRetryDelayMs > 0) {
                    await sleep(conflictRetryDelayMs);
                }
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
