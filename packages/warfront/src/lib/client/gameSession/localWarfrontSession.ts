import {
    createLocalTickSession,
    type LocalTickSession,
    type LocalTickTimingSample
} from 'multiplayer-framework/client';
import type { WarfrontAction } from '#lib/game/actions/types.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { WarfrontSyncClient } from '#lib/client/net/WarfrontSyncClient.js';

export type LocalWarfrontSession = LocalTickSession<WarfrontAction>;

/** Browser-authoritative play loop for `playMode: local` (≤1 human). */
export function createLocalWarfrontSession(options: {
    sync: WarfrontSyncClient;
    onFinished: (state: WarfrontState) => void;
    tickMs?: number;
    onTickTiming?: (sample: LocalTickTimingSample) => void;
}): LocalWarfrontSession {
    return createLocalTickSession({
        sync: options.sync,
        createTickAction: () => ({ type: 'tickFrame' }),
        isFinished: state => state.phase === 'finished',
        onFinished: options.onFinished,
        tickMs: options.tickMs ?? WARFRONT_CONSTANTS.TICK_MS,
        onTickTiming: options.onTickTiming
    });
}
