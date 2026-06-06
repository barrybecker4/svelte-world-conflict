import { parseBookkeepingDiff, type BookkeepingDiff } from '@dnd/game-core/bookkeeping/schema';
import type { LLMProvider } from '../llm/types';
import { StructuredLlmParseError, structuredParseErrorDetail } from '../llm/structuredLlmDebug';
import { dndWarn } from '../dndLog';

const EMPTY_BOOKKEEPING_DIFF: BookkeepingDiff = { deltas: [], events: [] };

const BOOKKEEPING_PARSE_RETRY_USER_SUFFIX =
    '\n\nRETRY: Your previous output was not valid BookkeepingDiff JSON. Return ONLY one JSON object matching the schema (double-quoted keys). Use { "deltas": [], "events": [] } if the narrative did not change sheets, map, or objectives.';

export async function generateBookkeepingDiffWithRetry(
    gameId: string,
    threadId: string,
    provider: LLMProvider,
    req: {
        system: string;
        user: string;
        schemaHint: string;
    }
): Promise<{ diff: BookkeepingDiff; parseFailed: boolean }> {
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const diff = await provider.generateStructured({
                ...req,
                user: attempt === 0 ? req.user : req.user + BOOKKEEPING_PARSE_RETRY_USER_SUFFIX,
                parse: parseBookkeepingDiff
            });
            return { diff, parseFailed: false };
        } catch (e) {
            dndWarn(gameId, 'bookkeeping_parse_failed', {
                attempt,
                threadId,
                provider: provider.name,
                ...structuredParseErrorDetail(e)
            });
            if (attempt >= 1) {
                return { diff: EMPTY_BOOKKEEPING_DIFF, parseFailed: true };
            }
        }
    }
    return { diff: EMPTY_BOOKKEEPING_DIFF, parseFailed: true };
}

export function isStructuredParseError(error: unknown): error is StructuredLlmParseError {
    return error instanceof StructuredLlmParseError;
}
