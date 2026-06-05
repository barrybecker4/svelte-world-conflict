import type { GameRecord, Scenario } from '../../types';
import { requireLevelConstraints, transitionsFromLevel } from '../constraints/levelConstraints';
import { ensureLevelGenerated, switchActiveLevel } from '../generation/levelGeneration';

export interface BlueprintLevelTransitionTarget {
    fromRoomId?: string;
    toLevelId: string;
    toRoomId: string;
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
    const match = transitionsFromLevel(constraints, levels.activeLevelId).find(
        (t) => t.fromRoomId === fromRoomId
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
