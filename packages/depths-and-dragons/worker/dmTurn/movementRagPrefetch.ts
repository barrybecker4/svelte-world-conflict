import type { ChatMessage, GameRecord, Scenario } from '@dnd/game-core/types';
import { buildRagQueryBias } from '@dnd/game-core/scenario/objectiveProgress';
import { buildWwikRagQuery } from '@dnd/game-core/dice/wwikRoll';
import { selectEventsForPrompt } from '@dnd/game-core/event/eventLogVisibility';
import type { RagSnippet } from '../llm';
import type { RagService } from '../rag';

export function buildMovementRagQueryText(input: {
    scenario: Scenario | undefined;
    game: GameRecord;
    userBatch: ChatMessage[];
    historyThreadIds: string[];
    oocKnowledgeBeat: boolean;
    objectiveProgress: GameRecord['dnd']['objectiveProgress'];
}): string {
    const ragBias = buildRagQueryBias(input.scenario, input.objectiveProgress);
    if (input.oocKnowledgeBeat) {
        return buildWwikRagQuery({ userBatch: input.userBatch, game: input.game, ragBias });
    }
    return [
        ...selectEventsForPrompt(input.game.dnd.log, input.historyThreadIds)
            .slice(-3)
            .map((e) => e.text),
        ...input.userBatch.map((m) => m.text),
        ragBias
    ]
        .filter(Boolean)
        .join(' ');
}

export async function prefetchMovementRag(
    ragService: RagService,
    queryText: string,
    scenario: Scenario | undefined,
    oocKnowledgeBeat: boolean
): Promise<{ rules: RagSnippet[]; lore: RagSnippet[] }> {
    const lorePackId = scenario?.lorePackId ?? '';
    const loreTopK = oocKnowledgeBeat ? 5 : 3;
    const [rules, lore] = await Promise.all([
        oocKnowledgeBeat ? Promise.resolve([]) : ragService.queryRules(queryText),
        ragService.queryLore(queryText, { lorePackId, topK: loreTopK })
    ]);
    return { rules, lore };
}
