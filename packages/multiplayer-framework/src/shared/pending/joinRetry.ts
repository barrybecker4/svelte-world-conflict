import { logger } from '../platform/logger';

export type JoinRetryReason = 'slot_taken' | 'version_conflict' | 'stale_read' | 'game_changed';

export type JoinAttemptResult<TResult> =
    | { outcome: 'success'; result: TResult }
    | { outcome: 'retry'; reason: JoinRetryReason }
    | { outcome: 'fail'; error: string; statusCode: number };

function retryBackoffMs(attempt: number): number {
    return Math.min(50 * 2 ** (attempt - 1), 400);
}

export async function joinPendingGameWithRetry<TResult>(options: {
    gameId: string;
    maxAttempts?: number;
    attempt: (attemptNumber: number) => Promise<JoinAttemptResult<TResult>>;
}): Promise<{ ok: true; result: TResult; attemptsUsed: number } | { ok: false; error: string; statusCode: number }> {
    const maxAttempts = options.maxAttempts ?? 8;
    let lastRetryReason: JoinRetryReason | null = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const result = await options.attempt(attempt);

        if (result.outcome === 'success') {
            if (attempt > 1) {
                logger.info(`Join succeeded after ${attempt} attempts`, {
                    gameId: options.gameId,
                    attemptsUsed: attempt
                });
            }
            return { ok: true, result: result.result, attemptsUsed: attempt };
        }

        if (result.outcome === 'fail') {
            return { ok: false, error: result.error, statusCode: result.statusCode };
        }

        lastRetryReason = result.reason;
        logger.warn('Join retry needed', {
            gameId: options.gameId,
            attempt,
            reason: result.reason
        });

        if (attempt < maxAttempts) {
            await new Promise(resolve => setTimeout(resolve, retryBackoffMs(attempt)));
        }
    }

    logger.error('Join failed after max attempts', {
        gameId: options.gameId,
        maxAttempts,
        lastReason: lastRetryReason
    });

    return { ok: false, error: 'Could not join, try again', statusCode: 409 };
}
