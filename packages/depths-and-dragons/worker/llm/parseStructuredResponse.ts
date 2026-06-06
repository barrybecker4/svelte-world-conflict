import { bookkeepingParseFailureReason } from '@dnd/game-core/bookkeeping/schema';
import { normalizeStructuredLlmResponse } from './normalizeStructuredLlmResponse';
import { StructuredLlmParseError, describeStructuredLlmResponse } from './structuredLlmDebug';

/** Parse structured LLM output after worker normalization; Zod parse runs in game-core. */
export function parseStructuredResponse<T>(
    response: unknown,
    parse: (raw: unknown) => T | null
): T {
    const debug = describeStructuredLlmResponse(response);
    try {
        const json = normalizeStructuredLlmResponse(response);
        const parsed = parse(json);
        if (parsed) return parsed;
        const zodDetail = bookkeepingParseFailureReason(json);
        const jsonPreview =
            typeof json === 'object' && json !== null
                ? JSON.stringify(json).slice(0, 320)
                : String(json).slice(0, 320);
        throw new StructuredLlmParseError(
            zodDetail
                ? `Failed to parse structured LLM response: ${zodDetail}`
                : 'Failed to parse structured LLM response',
            {
                ...debug,
                extractedJson: true,
                jsonPreview,
                ...(zodDetail ? { zodDetail } : {})
            }
        );
    } catch (e) {
        if (e instanceof StructuredLlmParseError) throw e;
        const msg = e instanceof Error ? e.message : String(e);
        throw new StructuredLlmParseError(`Failed to extract JSON from LLM: ${msg}`, debug);
    }
}
