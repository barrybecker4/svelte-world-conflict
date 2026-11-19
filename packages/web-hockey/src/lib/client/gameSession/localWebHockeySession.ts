import { createLocalTickSession, type LocalTickSession } from 'multiplayer-framework/client';
import type { WebHockeyAction } from '#lib/game/actions/types.js';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { WebHockeySyncClient } from '#lib/client/sync/WebHockeySyncClient.js';

export type LocalWebHockeySession = LocalTickSession<WebHockeyAction>;

/** Browser-authoritative play loop for `playMode: local` (≤1 human). */
export function createLocalWebHockeySession(options: {
    sync: WebHockeySyncClient;
    onFinished: (state: WebHockeyState) => void;
    tickMs?: number;
}): LocalWebHockeySession {
    return createLocalTickSession({
        sync: options.sync,
        createTickAction: () => ({ type: 'tickFrame' }),
        isFinished: state => state.phase === 'finished',
        onFinished: options.onFinished,
        tickMs: options.tickMs ?? WEB_HOCKEY_CONSTANTS.TICK_MS
    });
}
