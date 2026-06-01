import type { DndGameState, PendingImage } from '../types';
import { ensurePartyLayout } from '../party/partyMigration';
import { activeThreadIdForSlot, MAIN_THREAD_ID } from '../party/partyLayout';

export function pendingImagesMap(dnd: DndGameState): Record<string, PendingImage> {
    if (dnd.pendingImagesByThread && Object.keys(dnd.pendingImagesByThread).length > 0) {
        return dnd.pendingImagesByThread;
    }
    if (!dnd.pendingImage) return {};
    const threadId = dnd.pendingImage.threadId ?? MAIN_THREAD_ID;
    return { [threadId]: dnd.pendingImage };
}

export function pendingSceneImageForThread(
    dnd: DndGameState,
    threadId: string
): PendingImage | undefined {
    return pendingImagesMap(dnd)[threadId];
}

export function pendingSceneImageForSlot(dnd: DndGameState, slot: number): PendingImage | undefined {
    ensurePartyLayout(dnd);
    const threadId = activeThreadIdForSlot(dnd.party!, slot);
    return pendingSceneImageForThread(dnd, threadId);
}

export function setPendingSceneImage(
    dnd: DndGameState,
    threadId: string,
    image: Omit<PendingImage, 'threadId'>
): void {
    const next = { ...pendingImagesMap(dnd), [threadId]: { ...image, threadId } };
    dnd.pendingImagesByThread = next;
    delete dnd.pendingImage;
}

export function mergePendingImagesByThread(
    fresh: DndGameState,
    local: DndGameState
): Record<string, PendingImage> | undefined {
    const merged = { ...pendingImagesMap(fresh), ...pendingImagesMap(local) };
    return Object.keys(merged).length > 0 ? merged : undefined;
}

export function visiblePendingImagesForSlot(
    dnd: DndGameState,
    slot: number
): Record<string, PendingImage> | undefined {
    ensurePartyLayout(dnd);
    const threadId = activeThreadIdForSlot(dnd.party!, slot);
    const image = pendingSceneImageForThread(dnd, threadId);
    if (!image) return undefined;
    return { [threadId]: image };
}
