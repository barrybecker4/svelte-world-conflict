import type { CampaignLevelState, CampaignLevelsState, LevelBlueprint } from '../types';
import type { GameRecord, Scenario } from '../../types';
import {
    getLevelConstraints,
    levelDefinitionFor,
    requireLevelConstraints,
    resolveStartingLevelId
} from '../constraints/levelConstraints';
import type { LevelBlueprintLlmOutput } from '../constraints/levelBlueprintSchema';
import { resolveBlueprintForLevel } from './blueprintResolver';
import {
    createLevelStateFromBlueprint,
    projectLevelStateToMap,
    revealEntryRoomForSlots
} from './levelStateFactory';

export function scenarioUsesBlueprintLevels(scenario: Scenario | undefined): boolean {
    if (!scenario?.useBlueprintLevels) return false;
    return getLevelConstraints(scenario.id) != null;
}

export function ensureCampaignLevelsState(
    game: GameRecord,
    scenario: Scenario,
    memberSlots: number[],
    preferredVariantId?: string
): CampaignLevelsState {
    if (game.dnd.campaignLevels?.mode === 'blueprint') {
        return game.dnd.campaignLevels;
    }
    const constraints = requireLevelConstraints(scenario.id);
    const startingLevelId = resolveStartingLevelId(
        scenario.id,
        scenario.startingLocation?.id,
        scenario.startingLevelId
    );
    const { blueprint, variantId } = resolveBlueprintForLevel(
        game,
        scenario,
        startingLevelId,
        undefined,
        preferredVariantId
    );
    const levelState = createLevelStateFromBlueprint(
        blueprint,
        constraints,
        memberSlots,
        variantId
    );
    const campaignLevels: CampaignLevelsState = {
        activeLevelId: startingLevelId,
        mode: 'blueprint',
        levelsById: {
            [startingLevelId]: levelState
        }
    };
    game.dnd.campaignLevels = campaignLevels;
    game.dnd.explorationMap = projectLevelStateToMap(levelState, constraints, memberSlots);
    return campaignLevels;
}

export function getActiveLevelState(game: GameRecord): CampaignLevelState | undefined {
    const levels = game.dnd.campaignLevels;
    if (!levels) return undefined;
    return levels.levelsById[levels.activeLevelId];
}

export function ensureLevelGenerated(
    game: GameRecord,
    scenario: Scenario,
    levelId: string,
    memberSlots: number[],
    prebuiltBlueprint?: LevelBlueprint | LevelBlueprintLlmOutput,
    preferredVariantId?: string
): CampaignLevelState {
    const constraints = requireLevelConstraints(scenario.id);
    const levels = game.dnd.campaignLevels ?? {
        activeLevelId: levelId,
        mode: 'blueprint' as const,
        levelsById: {}
    };
    game.dnd.campaignLevels = levels;

    const existing = levels.levelsById[levelId];
    if (existing) return existing;

    const { blueprint, variantId } = resolveBlueprintForLevel(
        game,
        scenario,
        levelId,
        prebuiltBlueprint,
        preferredVariantId
    );
    const levelState = createLevelStateFromBlueprint(
        blueprint,
        constraints,
        memberSlots,
        variantId
    );
    levels.levelsById[levelId] = levelState;
    return levelState;
}

export function switchActiveLevel(
    game: GameRecord,
    scenario: Scenario,
    levelId: string,
    memberSlots: number[],
    entryRoomId?: string
): void {
    const constraints = requireLevelConstraints(scenario.id);
    const levelState = ensureLevelGenerated(game, scenario, levelId, memberSlots);
    const targetRoom = entryRoomId ?? levelDefinitionFor(constraints, levelId).startingRoomId;
    const positions: Record<string, string> = {};
    for (const slot of memberSlots) {
        positions[String(slot)] = targetRoom;
    }
    revealEntryRoomForSlots(levelState, targetRoom, memberSlots);

    game.dnd.campaignLevels!.activeLevelId = levelId;
    game.dnd.explorationMap = projectLevelStateToMap(
        levelState,
        constraints,
        memberSlots,
        positions
    );
}
