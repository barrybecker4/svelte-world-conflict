import { parseBookkeepingDiff, type BookkeepingDiff } from '@dnd/game-core/bookkeeping/schema';
import type { LLMProvider } from '../llm';
import { StructuredLlmParseError, structuredParseErrorDetail } from '../llm/structuredLlmDebug';
import { dndWarn } from '../dndLog';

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
): Promise<BookkeepingDiff> {
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            return await provider.generateStructured({
                ...req,
                user: attempt === 0 ? req.user : req.user + BOOKKEEPING_PARSE_RETRY_USER_SUFFIX,
                parse: parseBookkeepingDiff
            });
        } catch (e) {
            lastError = e;
            dndWarn(gameId, 'bookkeeping_parse_failed', {
                attempt,
                threadId,
                provider: provider.name,
                ...structuredParseErrorDetail(e)
            });
        }
    }
    if (lastError instanceof StructuredLlmParseError) throw lastError;
    throw lastError instanceof Error ? lastError : new StructuredLlmParseError(String(lastError));
}

export function isStructuredParseError(error: unknown): error is StructuredLlmParseError {
    return error instanceof StructuredLlmParseError;
}
