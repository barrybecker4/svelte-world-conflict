import type { CampaignLevelState, LevelBlueprint } from '../types';
import type { ScenarioLevelConstraints } from '../types';
import { levelDefinitionFor } from '../constraints/levelConstraints';
import { createInitialRevealState, projectLevelToExplorationMap } from '../blueprintToMap';

export function createLevelStateFromBlueprint(
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints,
    memberSlots: number[],
    variantId?: string
): CampaignLevelState {
    const levelDef = levelDefinitionFor(constraints, blueprint.levelId);
    const revealState = createInitialRevealState(
        levelDef.startingRoomId,
        memberSlots,
        blueprint.entities
    );
    return { blueprint, revealState, variantId };
}

export function revealEntryRoomForSlots(
    levelState: CampaignLevelState,
    targetRoom: string,
    memberSlots: number[]
): void {
    for (const slot of memberSlots) {
        const key = String(slot);
        if (!levelState.revealState.revealedBySlot[key]) {
            levelState.revealState.revealedBySlot[key] = [];
        }
        const slotRevealed = levelState.revealState.revealedBySlot[key]!;
        if (!slotRevealed.includes(targetRoom)) {
            slotRevealed.push(targetRoom);
        }
    }
    if (!levelState.revealState.revealedRoomIds.includes(targetRoom)) {
        levelState.revealState.revealedRoomIds.push(targetRoom);
    }
}

export function projectLevelStateToMap(
    levelState: CampaignLevelState,
    constraints: ScenarioLevelConstraints,
    memberSlots: number[],
    positions?: Record<string, string>
) {
    return projectLevelToExplorationMap(levelState, constraints, memberSlots, positions);
}
