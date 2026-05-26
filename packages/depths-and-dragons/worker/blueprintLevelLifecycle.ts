import type { GameRecord, Scenario } from '../src/lib/game/types';
import type { LlmProvider } from './llm/types';
import { requireLevelConstraints, transitionsFromLevel } from '../src/lib/game/level/levelConstraints';
import type { BlueprintLevelTransitionTarget } from '../src/lib/game/level/levelState';
import {
    ensureLevelGenerated,
    findBlueprintLevelTransition,
    hydrateCampaignLevels,
    isBlueprintMode,
    scenarioUsesBlueprintLevels
} from '../src/lib/game/level/levelState';
import { hasStaticMapBank } from '../src/lib/game/level/mapBank';
import { generateLevelBlueprint } from './generateLevelBlueprint';

export async function ensureBlueprintLevelForEntry(
    game: GameRecord,
    scenario: Scenario,
    levelId: string,
    provider: LlmProvider,
    memberSlots: number[]
): Promise<void> {
    if (!scenarioUsesBlueprintLevels(scenario)) return;
    const existing = game.dnd.campaignLevels?.levelsById[levelId];
    if (existing) return;

    if (hasStaticMapBank(scenario.id)) {
        ensureLevelGenerated(game, scenario, levelId, memberSlots);
        hydrateCampaignLevels(game, scenario);
        return;
    }

    const constraints = requireLevelConstraints(scenario.id);
    const blueprint = await generateLevelBlueprint(
        provider,
        constraints,
        levelId,
        game.gameId,
        scenario.title
    );
    ensureLevelGenerated(game, scenario, levelId, memberSlots, blueprint);
    hydrateCampaignLevels(game, scenario);
}

export async function prepareBlueprintLevelTransitions(
    game: GameRecord,
    scenario: Scenario,
    provider: LlmProvider,
    transition?: BlueprintLevelTransitionTarget & { fromRoomId?: string }
): Promise<void> {
    if (!isBlueprintMode(game) || !transition) return;
    const constraints = requireLevelConstraints(scenario.id);
    const levels = game.dnd.campaignLevels!;
    const currentRoomId =
        game.dnd.explorationMap?.positions['0'] ??
        Object.values(game.dnd.explorationMap?.positions ?? {})[0] ??
        transition.fromRoomId ??
        '';

    let toLevelId = transition.toLevelId;
    let toRoomId = transition.toRoomId;
    if (!toLevelId || !toRoomId) {
        const match =
            transitionsFromLevel(constraints, levels.activeLevelId).find(
                (t) => t.fromRoomId === transition.fromRoomId
            ) ??
            findBlueprintLevelTransition(
                constraints,
                levels.activeLevelId,
                currentRoomId,
                'return to surface'
            );
        if (!match) return;
        toLevelId = match.toLevelId;
        toRoomId = match.toRoomId;
    }

    const memberSlots = memberSlotsFromGame(game);
    ensureLevelGenerated(game, scenario, toLevelId, memberSlots);
    hydrateCampaignLevels(game, scenario);
}

export function memberSlotsFromGame(game: GameRecord): number[] {
    return Object.keys(game.dnd.sheets)
        .map((k) => parseInt(k, 10))
        .filter((n) => !Number.isNaN(n));
}
