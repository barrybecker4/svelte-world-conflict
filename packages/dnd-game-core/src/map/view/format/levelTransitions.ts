import type { GameRecord } from '../../../types';
import { isBlueprintMode } from '../../../level/levelState';
import {
    findLevelDefinition,
    getLevelConstraints,
    requireLevelConstraints,
    roomLevelId
} from '../../../level/constraints/levelConstraints';

export interface LevelTransitionExitView {
    direction: 'down' | 'up' | 'enter' | 'exit';
    toLevelId: string;
    toRoomId: string;
    toLabel: string;
    label: string;
    actionText: string;
}

function transitionActionText(direction: string, transitionLabel?: string): string {
    switch (direction) {
        case 'down':
            return 'descend the staircase';
        case 'up':
            return 'climb back up the stairs';
        case 'exit':
            return transitionLabel ? `take ${transitionLabel.toLowerCase()}` : 'exit to the surface';
        case 'enter':
            return transitionLabel ? `enter via ${transitionLabel.toLowerCase()}` : 'enter';
        default:
            return 'go';
    }
}

export function activeBlueprintLevelLabel(game: GameRecord): string | undefined {
    const levelId = game.dnd.campaignLevels?.activeLevelId;
    if (!levelId || !isBlueprintMode(game)) return undefined;
    const pack = getLevelConstraints(game.dnd.scenarioId);
    if (!pack) return levelId;
    return findLevelDefinition(pack, levelId)?.label ?? levelId;
}

export function listLevelTransitionExits(game: GameRecord, roomId: string): LevelTransitionExitView[] {
    const map = game.dnd.explorationMap;
    const levels = game.dnd.campaignLevels;
    if (!map || !levels || !isBlueprintMode(game)) return [];

    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const levelId = roomLevelId(constraints, roomId);
    if (!levelId) return [];

    const out: LevelTransitionExitView[] = [];
    for (const t of constraints.levelTransitions) {
        if (t.fromLevelId !== levelId || t.fromRoomId !== roomId) continue;
        if (!t.direction) continue;
        const toLabel = map.locations[t.toRoomId]?.label ?? t.toRoomId;
        out.push({
            direction: t.direction,
            toLevelId: t.toLevelId,
            toRoomId: t.toRoomId,
            toLabel,
            label: t.label ?? `${t.direction} to ${toLabel}`,
            actionText: transitionActionText(t.direction, t.label)
        });
    }
    return out;
}

export function listLevelTransitionHints(game: GameRecord, roomId: string): string[] {
    return listLevelTransitionExits(game, roomId).map(
        (t) =>
            `  ${t.actionText} → ${t.toRoomId} (${t.toLabel}) [open] — ${t.label} — to move: movement { "levelTransition": { "toLevelId": "${t.toLevelId}", "toRoomId": "${t.toRoomId}" } }`
    );
}
