import type { GameRecord } from '../src/lib/game/types';
import { parseCompressedSummary } from '../src/lib/game/bookkeeping/bookkeeping';
import {
    mergeThreadCompressedSummary
} from '../src/lib/game/event/compressedLog';
import { eventsForThread } from '../src/lib/game/event/eventLogVisibility';
import type { createLLMProvider } from './llm/index';
import { StructuredLlmParseError } from './llm/structuredLlmDebug';
import { dndWarn } from './dndLog';

export async function compressThreadLog(
    gameId: string,
    game: GameRecord,
    provider: ReturnType<typeof createLLMProvider>,
    context: string,
    threadId: string,
    broadcastToGame: (gameId: string, message: unknown) => void
): Promise<void> {
    const events = eventsForThread(game.dnd.log, threadId);
    if (!events.length) return;
    try {
        const result = await provider.generateStructured({
            system: 'Summarize these RPG events into one compact paragraph for the DM.',
            user: events.map((e) => e.text).join('\n') + '\n\nLatest: ' + context,
            schemaHint: '{ "summary": string }',
            parse: parseCompressedSummary
        });
        game.dnd.log = mergeThreadCompressedSummary(game.dnd.log, threadId, result.summary);
    } catch (e) {
        const message = e instanceof Error ? e.message : 'Log compression failed';
        const detail: Record<string, unknown> = {
            error: message,
            recentEventCount: events.length,
            provider: provider.name
        };
        if (e instanceof StructuredLlmParseError) {
            Object.assign(detail, e.debug);
        }
        dndWarn(gameId, 'compress_log_failed', detail);
        broadcastToGame(gameId, {
            type: 'sessionWorkerWarning',
            message: `Could not compress event log: ${message}`
        });
    }
}
