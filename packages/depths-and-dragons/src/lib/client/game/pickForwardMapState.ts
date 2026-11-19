import type { CampaignLevelsState, ExplorationMap, GameRecord } from '@dnd/game-core/types';
import { connectionKey } from '@dnd/game-core/map/directions/mapDirections';
import { getLevelConstraints } from '@dnd/game-core/level/constraints/levelConstraints';
import { shouldReplaceSceneUrl } from '#lib/client/game/displayedSceneUrl.js';

function connectionDoorStates(map: ExplorationMap): Map<string, boolean | undefined> {
    const out = new Map<string, boolean | undefined>();
    for (const conn of map.connections) {
        out.set(connectionKey(conn.from, conn.to), conn.doorOpen);
    }
    return out;
}

/** True when party positions, door states, or level identity differ (same lastUpdateAt can still mean a new move). */
export function explorationMapLayoutChanged(
    prev: ExplorationMap | undefined,
    incoming: ExplorationMap | undefined
): boolean {
    if (prev === incoming) return false;
    if (!prev || !incoming) return prev !== incoming;
    if (prev.blueprintLevelId !== incoming.blueprintLevelId) return true;
    const slotKeys = new Set([...Object.keys(prev.positions ?? {}), ...Object.keys(incoming.positions ?? {})]);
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

function explorationProgressScore(map: ExplorationMap | undefined, playerSlot: number): number {
    if (!map) return 0;
    const slotKey = String(playerSlot);
    const explored = map.exploredBySlot?.[slotKey]?.length ?? 0;
    const locations = Object.keys(map.locations ?? {}).length;
    return explored * 1000 + locations;
}

function campaignLevelProgressScore(scenarioId: string, levels: CampaignLevelsState | undefined): number {
    if (!levels?.activeLevelId) return 0;
    const pack = getLevelConstraints(scenarioId);
    if (!pack) return 0;
    const idx = pack.levels.findIndex(level => level.id === levels.activeLevelId);
    return idx >= 0 ? idx : 0;
}

function combinedMapProgressScore(game: GameRecord, playerSlot: number): number {
    const mapScore = explorationProgressScore(game.dnd.explorationMap, playerSlot);
    const levelScore = campaignLevelProgressScore(game.dnd.scenarioId, game.dnd.campaignLevels);
    return levelScore * 10_000 + mapScore;
}

export type ForwardMapState = {
    explorationMap: ExplorationMap | undefined;
    campaignLevels: CampaignLevelsState | undefined;
};

function pickMapSnapshot(
    prevMap: ExplorationMap | undefined,
    incomingMap: ExplorationMap | undefined,
    prevLevels: CampaignLevelsState | undefined,
    incomingLevels: CampaignLevelsState | undefined,
    preferIncoming: boolean
): ForwardMapState {
    if (preferIncoming) {
        return {
            explorationMap: incomingMap ?? prevMap,
            campaignLevels: incomingLevels ?? prevLevels
        };
    }
    return {
        explorationMap: prevMap ?? incomingMap,
        campaignLevels: prevLevels ?? incomingLevels
    };
}

function resolveByProgressScore(prev: GameRecord, incoming: GameRecord, playerSlot: number): ForwardMapState | null {
    const prevLevelId = prev.dnd.campaignLevels?.activeLevelId;
    const incomingLevelId = incoming.dnd.campaignLevels?.activeLevelId;
    if (prevLevelId !== incomingLevelId) {
        return null;
    }

    const prevScore = combinedMapProgressScore(prev, playerSlot);
    const incomingScore = combinedMapProgressScore(incoming, playerSlot);
    if (incomingScore > prevScore) {
        return pickMapSnapshot(
            prev.dnd.explorationMap,
            incoming.dnd.explorationMap,
            prev.dnd.campaignLevels,
            incoming.dnd.campaignLevels,
            true
        );
    }
    if (prevScore > incomingScore) {
        return pickMapSnapshot(
            prev.dnd.explorationMap,
            incoming.dnd.explorationMap,
            prev.dnd.campaignLevels,
            incoming.dnd.campaignLevels,
            false
        );
    }
    return null;
}

function resolveWhenScoresTied(
    prev: GameRecord,
    incoming: GameRecord,
    incomingNewer: boolean,
    layoutChanged: boolean
): ForwardMapState {
    if (incomingNewer) {
        return pickMapSnapshot(
            prev.dnd.explorationMap,
            incoming.dnd.explorationMap,
            prev.dnd.campaignLevels,
            incoming.dnd.campaignLevels,
            true
        );
    }
    if (layoutChanged && incoming.dnd.explorationMap) {
        return {
            explorationMap: incoming.dnd.explorationMap,
            campaignLevels: incoming.dnd.campaignLevels ?? prev.dnd.campaignLevels
        };
    }
    return pickMapSnapshot(
        prev.dnd.explorationMap,
        incoming.dnd.explorationMap,
        prev.dnd.campaignLevels,
        incoming.dnd.campaignLevels,
        false
    );
}

/** Prefer the snapshot that reflects deeper exploration; avoids stale regressions to the entrance. */
export function pickForwardMapState(
    prev: GameRecord,
    incoming: GameRecord,
    playerSlot: number,
    incomingNewer: boolean
): ForwardMapState {
    const layoutChanged = explorationMapLayoutChanged(prev.dnd.explorationMap, incoming.dnd.explorationMap);
    const levelIdChanged = prev.dnd.campaignLevels?.activeLevelId !== incoming.dnd.campaignLevels?.activeLevelId;

    if (levelIdChanged && incoming.dnd.campaignLevels?.activeLevelId && incoming.dnd.explorationMap) {
        const prevLevelIdx = campaignLevelProgressScore(prev.dnd.scenarioId, prev.dnd.campaignLevels);
        const incomingLevelIdx = campaignLevelProgressScore(incoming.dnd.scenarioId, incoming.dnd.campaignLevels);
        if (incomingLevelIdx < prevLevelIdx) {
            return {
                explorationMap: incoming.dnd.explorationMap,
                campaignLevels: incoming.dnd.campaignLevels
            };
        }
    }

    if (!layoutChanged && !levelIdChanged) {
        return pickMapSnapshot(
            prev.dnd.explorationMap,
            incoming.dnd.explorationMap,
            prev.dnd.campaignLevels,
            incoming.dnd.campaignLevels,
            true
        );
    }

    const byScore = resolveByProgressScore(prev, incoming, playerSlot);
    if (byScore) return byScore;

    return resolveWhenScoresTied(prev, incoming, incomingNewer, layoutChanged);
}

export function mergeSceneUrlPatch(
    current: Record<string, string>,
    patch: Record<string, string> | undefined,
    scenarioCoverUrl?: string | null
): Record<string, string> {
    if (!patch) return current;
    const next = { ...current };
    let changed = false;
    for (const [threadId, url] of Object.entries(patch)) {
        const trimmed = url.trim();
        if (!trimmed) continue;
        if (!shouldReplaceSceneUrl(next[threadId], trimmed, scenarioCoverUrl)) continue;
        next[threadId] = trimmed;
        changed = true;
    }
    return changed ? next : current;
}
