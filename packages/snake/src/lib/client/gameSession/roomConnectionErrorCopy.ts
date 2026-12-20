import { isLocalDevelopment } from 'multiplayer-framework/shared';
import { ROOM_WORKER_CONFIG } from '#lib/room-config.js';

export type RoomConnectionErrorCopy = {
    offlineMessage: string;
    gapLostMessage: string;
    /** Empty string hides the instructions block in ConnectionError. */
    instructions: string;
};

const PROD_OFFLINE_MESSAGE = 'Unable to connect to the game server. Please check your connection and try again.';
const PROD_GAP_LOST_MESSAGE = 'Lost connection during play. Please reconnect or refresh the page.';

export function shouldShowRoomConnectionDevHints(isDevOverride?: boolean): boolean {
    if (isDevOverride !== undefined) return isDevOverride;
    const viteDev = !!(import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV;
    return isLocalDevelopment() || viteDev;
}

/**
 * Player-facing connection failure copy. Dev hosts keep npm / localhost worker hints;
 * production stays free of developer setup jargon.
 */
export function getRoomConnectionErrorCopy(options?: { isDev?: boolean; localHost?: string }): RoomConnectionErrorCopy {
    const isDev = shouldShowRoomConnectionDevHints(options?.isDev);
    const localHost = options?.localHost ?? ROOM_WORKER_CONFIG.localHost ?? 'localhost:8794';

    if (!isDev) {
        return {
            offlineMessage: PROD_OFFLINE_MESSAGE,
            gapLostMessage: PROD_GAP_LOST_MESSAGE,
            instructions: ''
        };
    }

    return {
        offlineMessage: `Not connected to room worker (${localHost}). Run npm run dev from packages/snake and confirm the ROOM process is up.`,
        gapLostMessage: 'Lost room WebSocket during play. Reconnect or restart the snake room worker.',
        instructions:
            'To start the snake room worker, run from the repo root:\nnpm run dev -w snake\nThen refresh this page.'
    };
}
