import type {
    CampaignLevelState,
    CampaignLevelsState,
    GameRecord,
    LevelBlueprint,
    Scenario
} from '../types';
import {
    getLevelConstraints,
    levelDefinitionFor,
    requireLevelConstraints,
    resolveStartingLevelId
} from './levelConstraints';
import {
    allowProceduralMapFallback,
    hasStaticMapBank,
    loadStaticBlueprint,
    selectVariantId
} from './mapBank';
import { generateProceduralBlueprint } from './proceduralBlueprint';
import { resolveDifficulty } from '../difficulty';
import {
    mergeBlueprintWithConstraints,
    validateBlueprintAgainstConstraints
} from './blueprintValidator';
import {
    createInitialRevealState,
    projectLevelToExplorationMap
} from './blueprintToMap';
import { campaignLevelSeed } from './levelSeed';
import type { LevelBlueprintLlmOutput } from './levelBlueprintSchema';

interface ResolvedBlueprint {
    blueprint: LevelBlueprint;
    variantId?: string;
}

function resolveBlueprintForLevel(
    game: GameRecord,
    scenario: Scenario,
    levelId: string,
    prebuiltBlueprint?: LevelBlueprint | LevelBlueprintLlmOutput,
    preferredVariantId?: string
): ResolvedBlueprint {
    const constraints = requireLevelConstraints(scenario.id);
    const seed = campaignLevelSeed(game.gameId, levelId);
    const now = Date.now();

    if (prebuiltBlueprint && 'levelId' in prebuiltBlueprint) {
        return {
            blueprint: prebuiltBlueprint,
            variantId: prebuiltBlueprint.variantId
        };
    }

    if (prebuiltBlueprint) {
        const blueprint = mergeBlueprintWithConstraints(
            prebuiltBlueprint,
            constraints,
            levelId,
            seed,
            now
        );
        const validation = validateBlueprintAgainstConstraints(blueprint, constraints);
        if (validation.ok) {
            return { blueprint };
        }
    }

    if (hasStaticMapBank(scenario.id)) {
        const variantId =
            preferredVariantId ?? selectVariantId(game.gameId, levelId, scenario.id);
        const blueprint = loadStaticBlueprint(scenario.id, levelId, variantId);
        return { blueprint, variantId };
    }

    if (allowProceduralMapFallback()) {
        return {
            blueprint: generateProceduralBlueprint(constraints, levelId, game.gameId, now, {
                difficulty: resolveDifficulty(game.dnd)
            })
        };
    }

    throw new Error(
        `No static map bank for scenario "${scenario.id}" (level ${levelId}). Run generate:map-variants or set ALLOW_PROCEDURAL_MAP_FALLBACK=true.`
    );
}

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
    const levelDef = levelDefinitionFor(constraints, startingLevelId);
    const { blueprint, variantId } = resolveBlueprintForLevel(
        game,
        scenario,
        startingLevelId,
        undefined,
        preferredVariantId
    );
    const revealState = createInitialRevealState(
        levelDef.startingRoomId,
        memberSlots,
        blueprint.entities
    );
    const campaignLevels: CampaignLevelsState = {
        activeLevelId: startingLevelId,
        mode: 'blueprint',
        levelsById: {
            [startingLevelId]: { blueprint, revealState, variantId }
        }
    };
    game.dnd.campaignLevels = campaignLevels;
    game.dnd.explorationMap = projectLevelToExplorationMap(
        campaignLevels.levelsById[startingLevelId]!,
        constraints,
        memberSlots
    );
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

    const levelDef = levelDefinitionFor(constraints, levelId);
    const revealState = createInitialRevealState(
        levelDef.startingRoomId,
        memberSlots,
        blueprint.entities
    );
    const levelState: CampaignLevelState = { blueprint, revealState, variantId };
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
    const positions: Record<string, string> = {};
    const targetRoom = entryRoomId ?? levelDefinitionFor(constraints, levelId).startingRoomId;
    for (const slot of memberSlots) {
        positions[String(slot)] = targetRoom;
        if (!levelState.revealState.revealedBySlot[String(slot)]) {
            levelState.revealState.revealedBySlot[String(slot)] = [];
        }
        const slotRevealed = levelState.revealState.revealedBySlot[String(slot)]!;
        if (!slotRevealed.includes(targetRoom)) {
            slotRevealed.push(targetRoom);
        }
    }
    if (!levelState.revealState.revealedRoomIds.includes(targetRoom)) {
        levelState.revealState.revealedRoomIds.push(targetRoom);
    }

    game.dnd.campaignLevels!.activeLevelId = levelId;
    game.dnd.explorationMap = projectLevelToExplorationMap(
        levelState,
        constraints,
        memberSlots,
        positions
    );
}
