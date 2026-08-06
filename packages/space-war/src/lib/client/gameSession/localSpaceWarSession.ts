import { createLocalTickSession, type LocalTickSession } from 'multiplayer-framework/client';
import type { SpaceWarAction } from '$lib/game/actions/types';
import type { SpaceWarState } from '$lib/game/entities/gameTypes';
import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { SpaceWarSyncClient } from '$lib/client/sync/SpaceWarSyncClient';

export type LocalSpaceWarSession = LocalTickSession<SpaceWarAction>;

/** Browser-authoritative play loop for `playMode: local` (≤1 human). */
export function createLocalSpaceWarSession(options: {
    sync: SpaceWarSyncClient;
    onFinished: (state: SpaceWarState) => void;
    tickMs?: number;
}): LocalSpaceWarSession {
    return createLocalTickSession({
        sync: options.sync,
        createTickAction: () => ({ type: 'tickFrame' }),
        isFinished: state => state.phase === 'finished',
        onFinished: options.onFinished,
        tickMs: options.tickMs ?? SPACE_WAR_CONSTANTS.TICK_MS
    });
}
