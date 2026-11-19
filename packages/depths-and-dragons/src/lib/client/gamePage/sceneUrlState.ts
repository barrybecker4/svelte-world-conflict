import type { GameRecord } from '@dnd/game-core/types';
import { scenarioCoverImageUrl } from '@dnd/game-core/scenario/scenarioAssets';
import { pendingImagesMap } from '@dnd/game-core/sceneImage/state';
import { shouldReplaceSceneUrl } from '#lib/client/game/displayedSceneUrl.js';
import { mergeSceneUrlPatch } from '#lib/client/game/pickForwardMapState.js';

export function rememberSceneImagePatch(
    sceneUrlsByThread: Record<string, string>,
    lastSceneUrlByThread: Record<string, string>,
    url: string,
    threadId: string
): { sceneUrlsByThread: Record<string, string>; lastSceneUrlByThread: Record<string, string> } {
    return {
        sceneUrlsByThread: { ...sceneUrlsByThread, [threadId]: url },
        lastSceneUrlByThread: { ...lastSceneUrlByThread, [threadId]: url }
    };
}

export function applySceneUrlsPatch(
    sceneUrlsByThread: Record<string, string>,
    lastSceneUrlByThread: Record<string, string>,
    patch: Record<string, string> | undefined,
    scenarioId: string
): { sceneUrlsByThread: Record<string, string>; lastSceneUrlByThread: Record<string, string> } {
    if (!patch) {
        return { sceneUrlsByThread, lastSceneUrlByThread };
    }
    const cover = scenarioCoverImageUrl(scenarioId);
    const nextScene = mergeSceneUrlPatch(sceneUrlsByThread, patch, cover);
    const nextLast = { ...lastSceneUrlByThread };
    let lastChanged = false;
    for (const [threadId, url] of Object.entries(patch)) {
        if (!shouldReplaceSceneUrl(nextLast[threadId], url, cover)) continue;
        nextLast[threadId] = url.trim();
        lastChanged = true;
    }
    return {
        sceneUrlsByThread: nextScene,
        lastSceneUrlByThread: lastChanged ? nextLast : lastSceneUrlByThread
    };
}

export function syncLastSceneUrlsFromGame(
    lastSceneUrlByThread: Record<string, string>,
    g: GameRecord
): Record<string, string> {
    const cover = scenarioCoverImageUrl(g.dnd.scenarioId);
    const next = { ...lastSceneUrlByThread };
    let changed = false;
    for (const [threadId, image] of Object.entries(pendingImagesMap(g.dnd))) {
        const url = image.url?.trim();
        if (!shouldReplaceSceneUrl(next[threadId], url, cover)) continue;
        next[threadId] = url!;
        changed = true;
    }
    return changed ? next : lastSceneUrlByThread;
}
