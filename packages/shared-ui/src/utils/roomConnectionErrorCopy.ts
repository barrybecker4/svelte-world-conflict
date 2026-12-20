import { isLocalDevelopment } from 'multiplayer-framework/shared';

export type RoomConnectionErrorCopy = {
    offlineMessage: string;
    gapLostMessage: string;
    /** Empty string hides the instructions block in ConnectionError. */
    instructions: string;
};

export type RoomConnectionWorkerConfig = {
    /** npm workspace package name, e.g. `snake`, `web-hockey`. */
    workspacePackage: string;
    /**
     * Short label used in “the X room worker” sentences.
     * Examples: `snake`, `tank-battle`, `Web Hockey`, `Warfront`.
     */
    workerLabel: string;
    /** Local room-worker host:port shown only in dev offline copy. */
    localHost: string;
};

const PROD_OFFLINE_MESSAGE =
    'Unable to connect to the game server. Please check your connection and try again.';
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
export function getRoomConnectionErrorCopy(
    config: RoomConnectionWorkerConfig,
    options?: { isDev?: boolean }
): RoomConnectionErrorCopy {
    const isDev = shouldShowRoomConnectionDevHints(options?.isDev);

    if (!isDev) {
        return {
            offlineMessage: PROD_OFFLINE_MESSAGE,
            gapLostMessage: PROD_GAP_LOST_MESSAGE,
            instructions: ''
        };
    }

    const { workspacePackage, workerLabel, localHost } = config;

    return {
        offlineMessage: `Not connected to room worker (${localHost}). Run npm run dev from packages/${workspacePackage} and confirm the ROOM process is up.`,
        gapLostMessage: `Lost room WebSocket during play. Reconnect or restart the ${workerLabel} room worker.`,
        instructions: `To start the ${workerLabel} room worker, run from the repo root:\nnpm run dev -w ${workspacePackage}\nThen refresh this page.`
    };
}
