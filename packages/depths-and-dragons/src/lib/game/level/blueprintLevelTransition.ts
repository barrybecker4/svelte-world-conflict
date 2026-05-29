import type { GameRecord, Scenario } from '../types';
import { requireLevelConstraints, transitionsFromLevel } from './levelConstraints';
import {
    hasBlueprintAscendIntent,
    hasBlueprintDescendIntent,
    hasBlueprintTownIntent
} from './blueprintIntent';
import { ensureLevelGenerated, switchActiveLevel } from './levelGeneration';

export interface BlueprintLevelTransitionTarget {
    fromRoomId?: string;
    toLevelId: string;
    toRoomId: string;
}

export function findBlueprintLevelTransition(
    constraints: ReturnType<typeof requireLevelConstraints>,
    activeLevelId: string,
    currentRoomId: string,
    combinedText: string
): BlueprintLevelTransitionTarget | undefined {
    const lower = combinedText.toLowerCase();

    if (hasBlueprintTownIntent(lower)) {
        const townDef = constraints.levels.find((l) => l.kind === 'town');
        if (townDef) {
            let toRoomId = townDef.startingRoomId;
            if (/\b(?:shrine|roadside)\b/i.test(lower)) {
                const shrine = constraints.requiredRooms.find(
                    (r) => r.levelId === townDef.id && r.roomId === 'shrine'
                );
                if (shrine) toRoomId = shrine.roomId;
            }
            return { toLevelId: townDef.id, toRoomId };
        }
    }

    if (hasBlueprintAscendIntent(lower)) {
        const up = constraints.levelTransitions.find(
            (t) => t.fromLevelId === activeLevelId && t.direction === 'up'
        );
        if (up) {
            return { fromRoomId: up.fromRoomId, toLevelId: up.toLevelId, toRoomId: up.toRoomId };
        }
    }

    if (hasBlueprintDescendIntent(lower)) {
        const fromCurrent = constraints.levelTransitions.find(
            (t) => t.fromRoomId === currentRoomId && t.direction === 'down'
        );
        if (fromCurrent) {
            return {
                fromRoomId: fromCurrent.fromRoomId,
                toLevelId: fromCurrent.toLevelId,
                toRoomId: fromCurrent.toRoomId
            };
        }
        const levelDown = constraints.levelTransitions.find(
            (t) => t.fromLevelId === activeLevelId && t.direction === 'down'
        );
        if (levelDown) {
            if (levelDown.fromRoomId !== currentRoomId) {
                return { toLevelId: activeLevelId, toRoomId: levelDown.fromRoomId };
            }
            return {
                fromRoomId: levelDown.fromRoomId,
                toLevelId: levelDown.toLevelId,
                toRoomId: levelDown.toRoomId
            };
        }
    }

    const norm = combinedText.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    for (const t of constraints.levelTransitions) {
        if (t.fromLevelId !== activeLevelId || t.fromRoomId !== currentRoomId) continue;
        if (t.direction !== 'enter' && t.direction !== 'exit') continue;
        const labelNorm = t.label
            ? t.label.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
            : '';
        const actionPhrase =
            t.direction === 'down'
                ? 'descend the staircase'
                : t.direction === 'up'
                  ? 'climb back up the stairs'
                  : t.direction === 'exit'
                    ? t.label
                        ? `take ${t.label.toLowerCase()}`
                        : 'exit to the surface'
                    : t.direction === 'enter'
                      ? t.label
                          ? `enter via ${t.label.toLowerCase()}`
                          : 'enter'
                      : 'go';
        const actionNorm = actionPhrase
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        const matchesPhrase = (phrase: string): boolean => {
            if (!phrase) return false;
            if (norm === phrase || norm.includes(phrase) || phrase.includes(norm)) return true;
            const words = phrase.split(' ').filter((w) => w.length > 2);
            return words.length > 0 && words.every((w) => norm.includes(w));
        };
        if (matchesPhrase(labelNorm) || matchesPhrase(actionNorm)) {
            return {
                fromRoomId: currentRoomId,
                toLevelId: t.toLevelId,
                toRoomId: t.toRoomId
            };
        }
    }

    return undefined;
}

export function applyBlueprintLevelTransition(
    game: GameRecord,
    scenario: Scenario,
    transition: BlueprintLevelTransitionTarget,
    memberSlots: number[]
): { toLevelId: string; toRoomId: string } {
    ensureLevelGenerated(game, scenario, transition.toLevelId, memberSlots);
    switchActiveLevel(game, scenario, transition.toLevelId, memberSlots, transition.toRoomId);
    return { toLevelId: transition.toLevelId, toRoomId: transition.toRoomId };
}

/** @deprecated Use applyBlueprintLevelTransition */
export function resolveLevelTransition(
    game: GameRecord,
    scenario: Scenario,
    fromRoomId: string,
    memberSlots: number[]
): { toLevelId: string; toRoomId: string } | undefined {
    const levels = game.dnd.campaignLevels;
    if (!levels) return undefined;
    const constraints = requireLevelConstraints(scenario.id);
    const transitions = transitionsFromLevel(constraints, levels.activeLevelId);
    const match =
        transitions.find((t) => t.fromRoomId === fromRoomId) ??
        findBlueprintLevelTransition(
            constraints,
            levels.activeLevelId,
            fromRoomId,
            'return to surface'
        );
    if (!match) return undefined;
    return applyBlueprintLevelTransition(
        game,
        scenario,
        {
            fromRoomId: match.fromRoomId,
            toLevelId: match.toLevelId,
            toRoomId: match.toRoomId
        },
        memberSlots
    );
}
