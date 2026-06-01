import { extractJsonFromText } from './extractStructuredJson';
import { StructuredLlmParseError, describeStructuredLlmResponse } from './structuredLlmDebug';

/** Top-level shapes produced by structured LLM calls (after JSON parse). */
function isDirectSchemaObject(raw: unknown): boolean {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
    const o = raw as Record<string, unknown>;
    if (Array.isArray(o.deltas) || Array.isArray(o.events)) return true;
    if (Array.isArray(o.rolls)) return true;
    if (o.movement != null) return true;
    if (typeof o.summary === 'string' && o.summary.trim()) return true;
    if (Array.isArray(o.rooms)) return true;
    if (o.mapUpdate != null) return true;
    if (Array.isArray(o.visualEntities)) return true;
    if (o.objectiveUpdate != null) return true;
    if (typeof o.partyRegroup === 'boolean') return true;
    if (typeof o.compressNow === 'boolean') return true;
    return false;
}

/**
 * Normalize a structured LLM payload to a plain JSON object for Zod parsers.
 * Accepts a direct schema object, a string containing JSON, or Workers AI `{ response }` only.
 */
export function normalizeStructuredLlmResponse(raw: unknown): unknown {
    if (raw == null) {
        throw new StructuredLlmParseError('Empty structured LLM response', describeStructuredLlmResponse(raw));
    }

    if (typeof raw === 'string') {
        return extractJsonFromText(raw);
    }

    if (typeof raw === 'object' && !Array.isArray(raw)) {
        const o = raw as Record<string, unknown>;
        if (isDirectSchemaObject(o)) return o;

        const response = o.response;
        if (response != null) {
            return normalizeStructuredLlmResponse(response);
        }

        const bookkeeping = o.bookkeeping ?? o.diff;
        if (bookkeeping != null && typeof bookkeeping === 'object' && !Array.isArray(bookkeeping)) {
            return normalizeStructuredLlmResponse(bookkeeping);
        }
    }

    throw new StructuredLlmParseError(
        'Structured LLM response must be a schema object or { response: string|object }',
        describeStructuredLlmResponse(raw)
    );
}
