import type { CharacterSheet, GameRecord, ScenarioObjectiveProgress } from '@dnd/game-core/types';
import type { DmPhase } from '$lib/client/dmPhase';
import {
    incomingChatTailCaughtUp,
    mergeChatTailDuringDmTurn,
    mergeChatTailWithPendingLocalDm
} from '$lib/client/dmTurnClient';
import { mergeRollTheaterState } from '@dnd/game-core/dice/theaterRolls';
import { pickForwardMapState } from '$lib/client/game/pickForwardMapState';
import { hydrateMapForRender } from '$lib/client/game/hydrateMapForRender';
import { syncSceneUrlsFromGame } from '$lib/client/game/syncSceneUrls';

function sheetsMateriallyChanged(
    prev: Record<string, CharacterSheet>,
    incoming: Record<string, CharacterSheet>
): boolean {
    for (const key of new Set([...Object.keys(prev), ...Object.keys(incoming)])) {
        const prevSheet = prev[key];
        const incomingSheet = incoming[key];
        if (!prevSheet || !incomingSheet) continue;
        if (prevSheet.level !== incomingSheet.level) return true;
        if ((prevSheet.xp ?? 0) !== (incomingSheet.xp ?? 0)) return true;
        if (prevSheet.hp.current !== incomingSheet.hp.current) return true;
        if (prevSheet.hp.max !== incomingSheet.hp.max) return true;
    }
    return false;
}

function objectiveCompletionScore(progress: ScenarioObjectiveProgress | undefined): number {
    if (!progress) return 0;
    return progress.subquestsComplete.length + (progress.primaryComplete ? 1 : 0);
}

function hasAnyPendingLevelUps(dnd: GameRecord['dnd']): boolean {
    return dnd.pendingLevelUps != null && Object.keys(dnd.pendingLevelUps).length > 0;
}

function mergeSheetsAndPendingLevelUps(
    prev: GameRecord,
    incoming: GameRecord,
    incomingNewer: boolean
): Pick<GameRecord['dnd'], 'sheets' | 'pendingLevelUps'> {
    const pendingLevelUps = incoming.dnd.pendingLevelUps ?? prev.dnd.pendingLevelUps;
    const useIncomingSheets =
        incomingNewer ||
        sheetsMateriallyChanged(prev.dnd.sheets, incoming.dnd.sheets) ||
        hasAnyPendingLevelUps(incoming.dnd) ||
        hasAnyPendingLevelUps(prev.dnd) ||
        hasAnyPendingLevelUps({ ...incoming.dnd, pendingLevelUps });
    return {
        sheets: useIncomingSheets ? incoming.dnd.sheets : prev.dnd.sheets,
        pendingLevelUps
    };
}

function mergeObjectiveProgressDuringDmTurn(
    prev: ScenarioObjectiveProgress | undefined,
    incoming: ScenarioObjectiveProgress | undefined
): ScenarioObjectiveProgress | undefined {
    if (!incoming) return prev;
    if (!prev) return incoming;
    return objectiveCompletionScore(incoming) >= objectiveCompletionScore(prev) ? incoming : prev;
}

export type MergeGameResult = {
    game: GameRecord;
    resetDm: boolean;
    sceneUrlsPatch?: Record<string, string>;
};

export function mergeGameDuringDmTurn(
    prev: GameRecord,
    incoming: GameRecord,
    dmPhase: DmPhase,
    playerSlot: number
): MergeGameResult {
    const incomingNewer =
        incoming.lastUpdateAt != null && prev.lastUpdateAt != null && incoming.lastUpdateAt > prev.lastUpdateAt;
    const sheetMerge = mergeSheetsAndPendingLevelUps(prev, incoming, incomingNewer);
    const forwardMap = pickForwardMapState(prev, incoming, playerSlot, incomingNewer);
    const mergedGame = {
        ...incoming,
        lastUpdateAt: Math.max(incoming.lastUpdateAt ?? 0, prev.lastUpdateAt ?? 0),
        dnd: {
            ...incoming.dnd,
            sheets: sheetMerge.sheets,
            explorationMap: forwardMap.explorationMap,
            campaignLevels: forwardMap.campaignLevels,
            objectiveProgress: mergeObjectiveProgressDuringDmTurn(
                prev.dnd.objectiveProgress,
                incoming.dnd.objectiveProgress
            ),
            chatTail: mergeChatTailDuringDmTurn(prev.dnd.chatTail, incoming.dnd.chatTail),
            rollTheater: mergeRollTheaterState(prev.dnd.rollTheater, incoming.dnd.rollTheater),
            pendingLevelUps: sheetMerge.pendingLevelUps
        }
    };
    hydrateMapForRender(mergedGame);
    const sceneUrlsPatch =
        incoming.dnd.pendingImage?.url || incoming.dnd.pendingImagesByThread
            ? syncSceneUrlsFromGame({}, incoming)
            : undefined;
    const caughtUp = incomingChatTailCaughtUp(prev.dnd.chatTail, incoming.dnd.chatTail);
    return {
        game: mergedGame,
        resetDm: dmPhase === 'committing' && caughtUp,
        sceneUrlsPatch
    };
}

export function mergeGameWhenIdle(prev: GameRecord | null, incoming: GameRecord, playerSlot: number): MergeGameResult {
    const incomingNewer =
        prev?.lastUpdateAt != null && incoming.lastUpdateAt != null && incoming.lastUpdateAt > prev.lastUpdateAt;
    const forwardMap =
        prev != null
            ? pickForwardMapState(prev, incoming, playerSlot, incomingNewer)
            : {
                  explorationMap: incoming.dnd.explorationMap,
                  campaignLevels: incoming.dnd.campaignLevels
              };
    const sheetMerge =
        prev != null ? mergeSheetsAndPendingLevelUps(prev, incoming, incomingNewer) : null;
    const mergedIdle = {
        ...incoming,
        lastUpdateAt:
            prev != null
                ? Math.max(incoming.lastUpdateAt ?? 0, prev.lastUpdateAt ?? 0)
                : incoming.lastUpdateAt,
        dnd: {
            ...incoming.dnd,
            ...(sheetMerge ?? {}),
            explorationMap: forwardMap.explorationMap,
            campaignLevels: forwardMap.campaignLevels
        }
    };
    hydrateMapForRender(mergedIdle);
    const chatTail = prev
        ? mergeChatTailWithPendingLocalDm(prev.dnd.chatTail, incoming.dnd.chatTail)
        : incoming.dnd.chatTail;
    const caughtUp = prev ? incomingChatTailCaughtUp(prev.dnd.chatTail, incoming.dnd.chatTail) : true;
    return {
        game: {
            ...mergedIdle,
            dnd: {
                ...mergedIdle.dnd,
                chatTail,
                rollTheater: mergeRollTheaterState(prev?.dnd.rollTheater, incoming.dnd.rollTheater)
            }
        },
        resetDm: caughtUp,
        sceneUrlsPatch: syncSceneUrlsFromGame({}, incoming)
    };
}
