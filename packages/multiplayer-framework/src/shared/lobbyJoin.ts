import { logger } from './logger';

export type JoinRetryReason = 'slot_taken' | 'version_conflict' | 'stale_read' | 'game_changed';

export interface NamedSeatPlayer {
    slotIndex: number;
    name?: string;
}

export interface PendingPlayerSlot {
    slotIndex: number;
    type: string;
}

export interface PendingConfigurationLike {
    playerSlots?: PendingPlayerSlot[];
}

export function findFirstEmptyNamedSeat(players: NamedSeatPlayer[]): number {
    return players.findIndex((p) => !p.name?.trim());
}

export function findFirstOpenConfiguredSlot(
    pendingConfiguration: PendingConfigurationLike | undefined,
    players: Array<{ slotIndex: number }>
): number {
    if (!pendingConfiguration?.playerSlots) return -1;

    const openSlots = pendingConfiguration.playerSlots
        .filter((slot) => slot.type === 'Open')
        .sort((a, b) => a.slotIndex - b.slotIndex);

    const available = openSlots.find(
        (slot) => !players.some((player) => player.slotIndex === slot.slotIndex)
    );

    return available?.slotIndex ?? -1;
}

export function findFirstUnclaimedStudentSlot(game: {
    players: Array<{ slotIndex: number }>;
    playerRoles: Record<string, string>;
    slotClaims?: Record<string, string>;
}): number {
    const studentSlots = Object.entries(game.playerRoles)
        .filter(([, role]) => role === 'student')
        .map(([slot]) => Number(slot))
        .sort((a, b) => a - b);

    return studentSlots.find((slot) => !game.slotClaims?.[String(slot)]) ?? -1;
}

export function isNamedSeatAvailable(players: NamedSeatPlayer[], slotIndex: number): boolean {
    const player = players.find((p) => p.slotIndex === slotIndex);
    return !player?.name?.trim();
}

export type JoinAttemptResult<TResult> =
    | { outcome: 'success'; result: TResult }
    | { outcome: 'retry'; reason: JoinRetryReason }
    | { outcome: 'fail'; error: string; statusCode: number };

export async function joinPendingGameWithRetry<TResult>(options: {
    gameId: string;
    maxAttempts?: number;
    attempt: (attemptNumber: number) => Promise<JoinAttemptResult<TResult>>;
}): Promise<
    | { ok: true; result: TResult; attemptsUsed: number }
    | { ok: false; error: string; statusCode: number }
> {
    const maxAttempts = options.maxAttempts ?? 5;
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
    }

    logger.error('Join failed after max attempts', {
        gameId: options.gameId,
        maxAttempts,
        lastReason: lastRetryReason
    });

    return { ok: false, error: 'Could not join, try again', statusCode: 409 };
}
