import type { CharacterSheet, GameRecord, PendingLevelUp } from '@dnd/game-core/types';
import type { DmPhase } from '$lib/client/dmPhase';
import {
    incomingChatTailCaughtUp,
    isDmTurnInProgress,
    mergeChatTailDuringDmTurn,
    mergeChatTailWithPendingLocalDm
} from '$lib/client/dmTurnClient';
import { filterGameRecordForSlot } from '@dnd/game-core/chat/chatVisibility';
import { prepareExplorationMapForRender } from '@dnd/game-core/map/explorationMap';
import { hydrateCampaignLevels } from '@dnd/game-core/level/levelState';
import { getScenarioById } from '@dnd/game-core/scenario/scenarios';
import { mergeRollTheaterState } from '@dnd/game-core/dice/theaterRolls';
import type { ScenarioObjectiveProgress } from '@dnd/game-core/types';
import { pickForwardMapState } from '$lib/client/game/pickForwardMapState';

export { explorationMapLayoutChanged } from '$lib/client/game/pickForwardMapState';

export function mergePendingLevelUpIntoGame(
    game: GameRecord,
    sheetId: string,
    pending: PendingLevelUp
): GameRecord {
    return {
        ...game,
        dnd: {
            ...game.dnd,
            pendingLevelUps: {
                ...game.dnd.pendingLevelUps,
                [sheetId]: pending
            }
        }
    };
}

export function applyLevelUpCommittedToGame(
    game: GameRecord,
    sheetId: string,
    completed: boolean,
    nextPending?: PendingLevelUp
): GameRecord {
    const pending = { ...game.dnd.pendingLevelUps };
    if (completed) {
        delete pending[sheetId];
    }
    if (nextPending) {
        pending[sheetId] = nextPending;
    }
    const pendingLevelUps = Object.keys(pending).length > 0 ? pending : undefined;
    return {
        ...game,
        dnd: {
            ...game.dnd,
            pendingLevelUps
        }
    };
}

export type ApplyIncomingGameStateInput = {
    prev: GameRecord | null;
    incoming: GameRecord;
    dmPhase: DmPhase;
    playerSlot: number;
    resetDm?: boolean;
};

export type ApplyIncomingGameStateResult = {
    game: GameRecord;
    resetDm: boolean;
    sceneUrlsPatch?: Record<string, string>;
};

export function filterIncomingGame(g: GameRecord, playerSlot: number): GameRecord {
    return filterGameRecordForSlot(g, playerSlot);
}

function sheetsHpChanged(
    prev: Record<string, CharacterSheet>,
    incoming: Record<string, CharacterSheet>
): boolean {
    for (const key of new Set([...Object.keys(prev), ...Object.keys(incoming)])) {
        const prevHp = prev[key]?.hp.current;
        const nextHp = incoming[key]?.hp.current;
        if (prevHp !== nextHp) return true;
    }
    return false;
}

export function syncSceneUrlsFromGame(
    current: Record<string, string>,
    g: GameRecord
): Record<string, string> {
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
        return {
            ...current,
            [pending.threadId ?? MAIN_THREAD_ID]: pending.url
        };
    }
    return current;
}

function objectiveCompletionScore(progress: ScenarioObjectiveProgress | undefined): number {
    if (!progress) return 0;
    return progress.subquestsComplete.length + (progress.primaryComplete ? 1 : 0);
}

function mergeObjectiveProgressDuringDmTurn(
    prev: ScenarioObjectiveProgress | undefined,
    incoming: ScenarioObjectiveProgress | undefined
): ScenarioObjectiveProgress | undefined {
    if (!incoming) return prev;
    if (!prev) return incoming;
    return objectiveCompletionScore(incoming) >= objectiveCompletionScore(prev)
        ? incoming
        : prev;
}

export function applyIncomingGameState(
    input: ApplyIncomingGameStateInput
): ApplyIncomingGameStateResult {
    const forceReset = input.resetDm === true;
    const prev = input.prev;
    const incoming =
        input.incoming.status === 'ACTIVE' || input.incoming.status === 'PAUSED'
            ? filterIncomingGame(input.incoming, input.playerSlot)
            : input.incoming;

    if (
        prev?.lastUpdateAt != null &&
        incoming.lastUpdateAt != null &&
        incoming.lastUpdateAt < prev.lastUpdateAt &&
        !forceReset
    ) {
        return { game: prev, resetDm: false };
    }

    if (!forceReset && isDmTurnInProgress(input.dmPhase) && prev) {
        const incomingNewer =
            incoming.lastUpdateAt != null &&
            prev.lastUpdateAt != null &&
            incoming.lastUpdateAt > prev.lastUpdateAt;
        const hpChanged = sheetsHpChanged(prev.dnd.sheets, incoming.dnd.sheets);
        const hasIncomingPending =
            incoming.dnd.pendingLevelUps != null &&
            Object.keys(incoming.dnd.pendingLevelUps).length > 0;
        const useIncomingSheets = incomingNewer || hpChanged || hasIncomingPending;
        const forwardMap = pickForwardMapState(prev, incoming, input.playerSlot, incomingNewer);
        const mergedGame = {
            ...incoming,
            lastUpdateAt: Math.max(incoming.lastUpdateAt ?? 0, prev.lastUpdateAt ?? 0),
            dnd: {
                ...incoming.dnd,
                sheets: useIncomingSheets ? incoming.dnd.sheets : prev.dnd.sheets,
                explorationMap: forwardMap.explorationMap,
                campaignLevels: forwardMap.campaignLevels,
                objectiveProgress: mergeObjectiveProgressDuringDmTurn(
                    prev.dnd.objectiveProgress,
                    incoming.dnd.objectiveProgress
                ),
                chatTail: mergeChatTailDuringDmTurn(prev.dnd.chatTail, incoming.dnd.chatTail),
                rollTheater: mergeRollTheaterState(prev.dnd.rollTheater, incoming.dnd.rollTheater),
                pendingLevelUps: incoming.dnd.pendingLevelUps ?? prev.dnd.pendingLevelUps
            }
        };
        const map = mergedGame.dnd.explorationMap;
        if (map) {
            const scenario = getScenarioById(mergedGame.dnd.scenarioId);
            if (scenario) hydrateCampaignLevels(mergedGame, scenario);
            prepareExplorationMapForRender(map);
        }
        const sceneUrlsPatch =
            incoming.dnd.pendingImage?.url || incoming.dnd.pendingImagesByThread
                ? syncSceneUrlsFromGame({}, incoming)
                : undefined;
        const caughtUp = incomingChatTailCaughtUp(prev.dnd.chatTail, incoming.dnd.chatTail);
        const resetDm = input.dmPhase === 'committing' && caughtUp;
        return { game: mergedGame, resetDm, sceneUrlsPatch };
    }

    const incomingNewer =
        prev?.lastUpdateAt != null &&
        incoming.lastUpdateAt != null &&
        incoming.lastUpdateAt > prev.lastUpdateAt;
    const forwardMap =
        prev != null
            ? pickForwardMapState(prev, incoming, input.playerSlot, incomingNewer)
            : {
                  explorationMap: incoming.dnd.explorationMap,
                  campaignLevels: incoming.dnd.campaignLevels
              };
    const mergedIdle = {
        ...incoming,
        dnd: {
            ...incoming.dnd,
            explorationMap: forwardMap.explorationMap,
            campaignLevels: forwardMap.campaignLevels
        }
    };
    if (mergedIdle.dnd.explorationMap) {
        const scenario = getScenarioById(mergedIdle.dnd.scenarioId);
        if (scenario) hydrateCampaignLevels(mergedIdle, scenario);
        prepareExplorationMapForRender(mergedIdle.dnd.explorationMap);
    }
    const chatTail = prev
        ? mergeChatTailWithPendingLocalDm(prev.dnd.chatTail, incoming.dnd.chatTail)
        : incoming.dnd.chatTail;
    const caughtUp = prev
        ? incomingChatTailCaughtUp(prev.dnd.chatTail, incoming.dnd.chatTail)
        : true;
    const rollTheater = mergeRollTheaterState(prev?.dnd.rollTheater, incoming.dnd.rollTheater);
    return {
        game: {
            ...mergedIdle,
            dnd: {
                ...mergedIdle.dnd,
                chatTail,
                rollTheater
            }
        },
        resetDm: caughtUp,
        sceneUrlsPatch: syncSceneUrlsFromGame({}, incoming)
    };
}
