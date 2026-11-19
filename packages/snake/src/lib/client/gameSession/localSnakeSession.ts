import { createLocalTickSession, type LocalTickSession } from 'multiplayer-framework/client';
import type { SnakeAction } from '#lib/game/actions/types.js';
import type { SnakeState } from '#lib/game/entities/gameTypes.js';
import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { SnakeSyncClient } from '#lib/client/sync/SnakeSyncClient.js';

export type LocalSnakeSession = LocalTickSession<SnakeAction>;

/**
 * Browser-authoritative play loop for `playMode: local` (≤1 human).
 * Drives tickFrame locally; turns/resign apply through the same sync client as room play.
 */
export function createLocalSnakeSession(options: {
    sync: SnakeSyncClient;
    onFinished: (state: SnakeState) => void;
    tickMs?: number;
}): LocalSnakeSession {
    return createLocalTickSession({
        sync: options.sync,
        createTickAction: () => ({ type: 'tickFrame' }),
        isFinished: state => state.phase === 'finished',
        onFinished: options.onFinished,
        tickMs: options.tickMs ?? SNAKE_CONSTANTS.TICK_MS
    });
}
