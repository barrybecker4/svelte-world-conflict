import type { GameRecord, Scenario } from '../../types';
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
