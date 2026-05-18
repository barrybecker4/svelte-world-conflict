import { coerceToNarrativeText } from './coerceNarrativeText';
import { extractStructuredPayload } from './extractStructuredJson';
import { StructuredLlmParseError, describeStructuredLlmResponse } from './structuredLlmDebug';

const WRAPPER_KEYS = ['response', 'result', 'output', 'text', 'content', 'message'] as const;

function collectStructuredCandidates(response: unknown): unknown[] {
    const candidates: unknown[] = [];
    try {
        candidates.push(extractStructuredPayload(response));
    } catch {
        /* model may have returned prose or a nested envelope */
    }
    candidates.push(response);
    const text = coerceToNarrativeText(response).trim();
    if (text) candidates.push(text);
    if (response && typeof response === 'object' && !Array.isArray(response)) {
        const o = response as Record<string, unknown>;
        for (const key of WRAPPER_KEYS) {
            if (o[key] != null) candidates.push(o[key]);
        }
    }
    return candidates;
}

/** Parse structured LLM output; tries JSON extraction then plain-text fallbacks. */
export function parseStructuredResponse<T>(
    response: unknown,
    parse: (raw: unknown) => T | null
): T {
    const debug = describeStructuredLlmResponse(response);
    for (const candidate of collectStructuredCandidates(response)) {
        const parsed = parse(candidate);
        if (parsed) return parsed;
    }

    try {
        const json = extractStructuredPayload(response);
        const parsed = parse(json);
        if (parsed) return parsed;
        throw new StructuredLlmParseError('Failed to parse structured LLM response', {
            ...debug,
            extractedJson: true
        });
    } catch (e) {
        if (e instanceof StructuredLlmParseError) throw e;
        const msg = e instanceof Error ? e.message : String(e);
        throw new StructuredLlmParseError(`Failed to extract JSON from LLM: ${msg}`, debug);
    }
}
