import type { GameRecord } from '@dnd/game-core/types';
import { MAIN_THREAD_ID } from '@dnd/game-core/party/partyLayout';

export function syncSceneUrlsFromGame(current: Record<string, string>, g: GameRecord): Record<string, string> {
    const fromMap = g.dnd.pendingImagesByThread;
    if (fromMap) {
        const next = { ...current };
        for (const [threadId, image] of Object.entries(fromMap)) {
            if (image.url) next[threadId] = image.url;
        }
        return next;
    }
    const pending = g.dnd.pendingImage;
    if (pending?.url) {
        return { ...current, [pending.threadId ?? MAIN_THREAD_ID]: pending.url };
    }
    return current;
}
