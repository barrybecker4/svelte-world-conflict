import type { LlmProvider } from './llm/types';
import type { LevelBlueprint, ScenarioLevelConstraints } from '../src/lib/game/types';
import {
    levelBlueprintLlmSchema,
    type LevelBlueprintLlmOutput
} from '../src/lib/game/level/levelBlueprintSchema';
import {
    mergeBlueprintWithConstraints,
    validateBlueprintAgainstConstraints
} from '../src/lib/game/level/blueprintValidator';
import { generateProceduralBlueprint } from '../src/lib/game/level/proceduralBlueprint';
import { campaignLevelSeed } from '../src/lib/game/level/levelSeed';
import {
    buildLevelBlueprintRepairPrompt,
    buildLevelBlueprintSystemPrompt,
    buildLevelBlueprintUserPrompt,
    LEVEL_BLUEPRINT_SCHEMA_HINT
} from './levelBlueprintPrompts';
import { parseStructuredResponse } from './llm/parseStructuredResponse';

const MAX_RETRIES = 2;

function parseLevelBlueprintLlm(raw: unknown): LevelBlueprintLlmOutput | null {
    const parsed = levelBlueprintLlmSchema.safeParse(raw);
    if (!parsed.success) return null;
    return parsed.data;
}

export async function generateLevelBlueprint(
    provider: LlmProvider,
    constraints: ScenarioLevelConstraints,
    levelId: string,
    gameId: string,
    scenarioTitle: string,
    now = Date.now()
): Promise<LevelBlueprint> {
    const seed = campaignLevelSeed(gameId, levelId);
    const fallback = () => generateProceduralBlueprint(constraints, levelId, gameId, now);

    try {
        let lastIssues: string[] = [];
        let userPrompt = buildLevelBlueprintUserPrompt(levelId, scenarioTitle);

        for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
            const system =
                attempt === 0
                    ? buildLevelBlueprintSystemPrompt(constraints, levelId, gameId)
                    : `${buildLevelBlueprintSystemPrompt(constraints, levelId, gameId)}\n\n${buildLevelBlueprintRepairPrompt(lastIssues)}`;

            const raw = await provider.generateStructured({
                system,
                user: userPrompt,
                schemaHint: LEVEL_BLUEPRINT_SCHEMA_HINT,
                parse: (value) => parseStructuredResponse(value, parseLevelBlueprintLlm)
            });

            const merged = mergeBlueprintWithConstraints(raw, constraints, levelId, seed, now);
            const validation = validateBlueprintAgainstConstraints(merged, constraints);
            if (validation.ok) {
                return merged;
            }
            lastIssues = validation.issues.map((i) => i.message);
            userPrompt = buildLevelBlueprintRepairPrompt(lastIssues);
        }
    } catch {
        return fallback();
    }

    return fallback();
}
