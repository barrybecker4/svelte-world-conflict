import { createLocalTickSession, type LocalTickSession } from 'multiplayer-framework/client';
import type { SplashAction } from '#lib/game/actions/types.js';
import type { SplashState } from '#lib/game/entities/gameTypes.js';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { SplashSyncClient } from '#lib/client/gameSession/SplashSyncClient.js';

export type LocalSplashSession = LocalTickSession<SplashAction>;

/**
 * Browser-authoritative play loop for `playMode: local` (≤1 human).
 * Tick actions go through SplashSyncClient → reduceSplash at TICK_MS (100).
 */
export function createLocalSplashSession(options: {
    sync: SplashSyncClient;
    onFinished: (state: SplashState) => void;
    tickMs?: number;
}): LocalSplashSession {
    return createLocalTickSession({
        sync: options.sync,
        createTickAction: () => ({ type: 'tickFrame' }) satisfies SplashAction,
        isFinished: state => state.phase === 'finished',
        onFinished: options.onFinished,
        tickMs: options.tickMs ?? SPLASH_CONSTANTS.TICK_MS
    });
}
