import type { CharacterSheet, ExplorationMap, GameRecord } from '@dnd/game-core/types';
import { connectionKey } from '@dnd/game-core/map/directions/mapDirections';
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

function connectionDoorStates(map: ExplorationMap): Map<string, boolean | undefined> {
    const out = new Map<string, boolean | undefined>();
    for (const conn of map.connections) {
        out.set(connectionKey(conn.from, conn.to), conn.doorOpen);
    }
    return out;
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

/** True when party positions, door states, or level identity differ (same lastUpdateAt can still mean a new move). */
export function explorationMapLayoutChanged(
    prev: ExplorationMap | undefined,
    incoming: ExplorationMap | undefined
): boolean {
    if (prev === incoming) return false;
    if (!prev || !incoming) return prev !== incoming;
    if (prev.blueprintLevelId !== incoming.blueprintLevelId) return true;
    const slotKeys = new Set([
        ...Object.keys(prev.positions ?? {}),
        ...Object.keys(incoming.positions ?? {})
    ]);
    for (const key of slotKeys) {
        if ((prev.positions[key] ?? '') !== (incoming.positions[key] ?? '')) return true;
    }
    const prevDoors = connectionDoorStates(prev);
    const incomingDoors = connectionDoorStates(incoming);
    for (const [key, open] of incomingDoors) {
        if (prevDoors.get(key) !== open) return true;
    }
    for (const key of prevDoors.keys()) {
        if (!incomingDoors.has(key)) return true;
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
        const levelChanged =
            incoming.dnd.campaignLevels?.activeLevelId !==
                prev.dnd.campaignLevels?.activeLevelId ||
            incoming.dnd.explorationMap?.blueprintLevelId !==
                prev.dnd.explorationMap?.blueprintLevelId;
        const mapLayoutChanged = explorationMapLayoutChanged(
            prev.dnd.explorationMap,
            incoming.dnd.explorationMap
        );
        const hpChanged = sheetsHpChanged(prev.dnd.sheets, incoming.dnd.sheets);
        const useIncomingMap = incomingNewer || levelChanged || mapLayoutChanged;
        const useIncomingSheets = incomingNewer || hpChanged;
        const mergedGame = {
            ...incoming,
            lastUpdateAt: Math.max(incoming.lastUpdateAt ?? 0, prev.lastUpdateAt ?? 0),
            dnd: {
                ...incoming.dnd,
                sheets: useIncomingSheets ? incoming.dnd.sheets : prev.dnd.sheets,
                explorationMap: useIncomingMap
                    ? incoming.dnd.explorationMap
                    : (prev.dnd.explorationMap ?? incoming.dnd.explorationMap),
                campaignLevels: useIncomingMap
                    ? incoming.dnd.campaignLevels
                    : (prev.dnd.campaignLevels ?? incoming.dnd.campaignLevels),
                objectiveProgress: mergeObjectiveProgressDuringDmTurn(
                    prev.dnd.objectiveProgress,
                    incoming.dnd.objectiveProgress
                ),
                chatTail: mergeChatTailDuringDmTurn(prev.dnd.chatTail, incoming.dnd.chatTail),
                rollTheater: mergeRollTheaterState(prev.dnd.rollTheater, incoming.dnd.rollTheater)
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

    if (incoming.dnd.explorationMap) {
        const scenario = getScenarioById(incoming.dnd.scenarioId);
        if (scenario) hydrateCampaignLevels(incoming, scenario);
        prepareExplorationMapForRender(incoming.dnd.explorationMap);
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
            ...incoming,
            dnd: {
                ...incoming.dnd,
                chatTail,
                rollTheater
            }
        },
        resetDm: caughtUp,
        sceneUrlsPatch: syncSceneUrlsFromGame({}, incoming)
    };
}
