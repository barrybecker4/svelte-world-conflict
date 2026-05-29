import type { ChatMessage } from '../../src/lib/game/types';
import { appendChatMessage } from '../../src/lib/game/chat/chatTail';
import {
    DM_FIRST_TOKEN_TIMEOUT_MS,
    DM_TURN_TIMEOUT_MS,
    NARRATIVE_TOKEN_BATCH_WORDS
} from '../../src/lib/game/constants';
import {
    buildEpilogueSystemPrompt,
    markScenarioCompleted,
    narrativeLooksLikeEpilogue,
    needsEpilogueBeat
} from '../epilogue';
import { selectHistoryForPrompt } from '../prompts';
import { batchNarrativeTokens } from '../parseImageTag';
import { consumeNarrativeStream } from '../consumeNarrativeStream';
import { finalizeDmNarrative } from '../finalizeDmNarrative';
import { dndLog } from '../dndLog';
import type { DmTurnState } from './types';

export async function runEpiloguePhase(state: DmTurnState): Promise<void> {
    const {
        gameId,
        host,
        game,
        threadId,
        provider,
        narrative,
        presentSlots,
        historyThreadIds
    } = state;

    const epilogueOutcome = needsEpilogueBeat(game);
    if (!epilogueOutcome) return;

    const reuseNarrative = narrativeLooksLikeEpilogue(narrative, epilogueOutcome);
    if (!reuseNarrative) {
        dndLog(gameId, 'epilogue_start', { outcome: epilogueOutcome, threadId });
        const epilogueSystem = buildEpilogueSystemPrompt(game, epilogueOutcome);
        const epilogueHistory = selectHistoryForPrompt(game, historyThreadIds).slice(-6);
        let epilogueText = await consumeNarrativeStream(
            gameId,
            provider.streamNarrative({
                system: epilogueSystem,
                rules: [],
                lore: [],
                history: epilogueHistory,
                userBatch: [],
                sheets: game.dnd.sheets
            }),
            {
                firstTokenMs: DM_FIRST_TOKEN_TIMEOUT_MS,
                totalMs: DM_TURN_TIMEOUT_MS,
                onText: (text) => {
                    for (const batched of batchNarrativeTokens(text, NARRATIVE_TOKEN_BATCH_WORDS)) {
                        host.broadcastToThread(
                            gameId,
                            threadId,
                            { type: 'dmNarrative', kind: 'token', text: batched },
                            game
                        );
                    }
                }
            }
        );
        epilogueText = finalizeDmNarrative(epilogueText, {
            userBatch: [],
            sheets: game.dnd.sheets,
            presentSlots,
            recentPlayerSlots: []
        });
        const epilogueMsg: ChatMessage = {
            id: crypto.randomUUID(),
            t: Date.now(),
            authorSlot: 'DM',
            kind: 'system',
            text: epilogueText,
            threadId,
            model: provider.narrativeModel
        };
        appendChatMessage(game.dnd, epilogueMsg);
        host.broadcastToThread(
            gameId,
            threadId,
            { type: 'dmNarrativeEnd', message: epilogueMsg },
            game
        );
    } else {
        dndLog(gameId, 'epilogue_reused_narrative', { outcome: epilogueOutcome, threadId });
    }
    markScenarioCompleted(game, epilogueOutcome);
    host.broadcastToGame(gameId, { type: 'gameCompleted', outcome: epilogueOutcome }, game);
    dndLog(gameId, 'scenario_completed', { outcome: epilogueOutcome, threadId });
}
