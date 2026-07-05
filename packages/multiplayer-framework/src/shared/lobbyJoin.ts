import { logger } from './logger';

export type JoinRetryReason = 'slot_taken' | 'version_conflict' | 'stale_read' | 'game_changed';

export interface VersionedPendingGame {
    lastUpdateAt: number;
}

export class PendingVersionConflictError extends Error {
    readonly name = 'PendingVersionConflictError';

    constructor(
        readonly expectedLastUpdateAt: number,
        readonly actualLastUpdateAt: number
    ) {
        super('Pending game was modified by another request');
    }
}

/** Fail the save when another join (or lobby update) changed the record since load. */
export function assertPendingVersionUnchanged(
    expectedLastUpdateAt: number,
    current: VersionedPendingGame | null | undefined
): void {
    const actual = current?.lastUpdateAt ?? 0;
    if (actual !== expectedLastUpdateAt) {
        throw new PendingVersionConflictError(expectedLastUpdateAt, actual);
    }
}

export function isPendingVersionConflict(error: unknown): boolean {
    if (error instanceof PendingVersionConflictError) {
        return true;
    }
    return error instanceof Error && error.name === 'VersionConflictError';
}

export function bumpPendingLastUpdateAt<T extends VersionedPendingGame>(game: T): T {
    game.lastUpdateAt = Date.now();
    return game;
}

export function findPlayerSlotByName(
    players: Array<{ slotIndex: number; name?: string }>,
    playerName: string | null | undefined
): number | null {
    const trimmed = playerName?.trim();
    if (!trimmed) {
        return null;
    }
    const match = players.find((p) => p.name?.trim() === trimmed);
    return match?.slotIndex ?? null;
}

/** Prefer name match so "You" stays correct even if slot index drifts. */
export function isCurrentPlayerForSlot(options: {
    slotIndex: number;
    slotPlayerName?: string | null;
    currentPlayerName?: string | null;
    currentPlayerId?: number | null;
}): boolean {
    const name = options.currentPlayerName?.trim();
    const slotName = options.slotPlayerName?.trim();
    if (name && slotName) {
        return name === slotName;
    }
    return options.currentPlayerId != null && options.currentPlayerId === options.slotIndex;
}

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

function retryBackoffMs(attempt: number): number {
    return Math.min(50 * 2 ** (attempt - 1), 400);
}

export async function joinPendingGameWithRetry<TResult>(options: {
    gameId: string;
    maxAttempts?: number;
    attempt: (attemptNumber: number) => Promise<JoinAttemptResult<TResult>>;
}): Promise<
    | { ok: true; result: TResult; attemptsUsed: number }
    | { ok: false; error: string; statusCode: number }
> {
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
            await new Promise((resolve) => setTimeout(resolve, retryBackoffMs(attempt)));
        }
    }

    logger.error('Join failed after max attempts', {
        gameId: options.gameId,
        maxAttempts,
        lastReason: lastRetryReason
    });

    return { ok: false, error: 'Could not join, try again', statusCode: 409 };
}
