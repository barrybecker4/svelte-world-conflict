import { coerceToNarrativeText } from './coerceNarrativeText';
import { extractStructuredPayload } from './extractStructuredJson';

/** Parse structured LLM output; tries JSON extraction then plain-text fallbacks. */
export function parseStructuredResponse<T>(
    response: unknown,
    parse: (raw: unknown) => T | null
): T {
    const candidates: unknown[] = [];
    try {
        candidates.push(extractStructuredPayload(response));
    } catch {
        /* model may have returned prose instead of JSON */
    }
    candidates.push(response);
    const text = coerceToNarrativeText(response).trim();
    if (text) candidates.push(text);

    for (const candidate of candidates) {
        const parsed = parse(candidate);
        if (parsed) return parsed;
    }

    let json: unknown;
    try {
        json = extractStructuredPayload(response);
    } catch (e) {
        const raw = text.slice(0, 400);
        const msg = e instanceof Error ? e.message : String(e);
        throw new Error(`Failed to extract JSON from LLM: ${msg}${raw ? ` (raw: ${raw}…)` : ''}`);
    }
    throw new Error('Failed to parse structured LLM response');
}
