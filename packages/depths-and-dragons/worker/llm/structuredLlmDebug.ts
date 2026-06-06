import { coerceToNarrativeText } from './coerceNarrativeText';

export class StructuredLlmParseError extends Error {
    readonly debug: Record<string, unknown>;

    constructor(message: string, debug: Record<string, unknown>) {
        super(message);
        this.name = 'StructuredLlmParseError';
        this.debug = debug;
    }
}

/** Workers AI structured envelope; the only wrapper key normalized in worker/llm. */
const RESPONSE_ENVELOPE_KEY = 'response';

/** Safe snapshot of an LLM payload for logs when JSON parsing fails. */
export function describeStructuredLlmResponse(response: unknown): Record<string, unknown> {
    const coerced = coerceToNarrativeText(response).trim();
    const out: Record<string, unknown> = {
        responseType:
            response === null ? 'null' : Array.isArray(response) ? 'array' : typeof response,
        coercedChars: coerced.length
    };
    if (coerced) out.coercedPreview = coerced.slice(0, 240);

    if (response && typeof response === 'object' && !Array.isArray(response)) {
        const o = response as Record<string, unknown>;
        out.topLevelKeys = Object.keys(o).slice(0, 16);
        const v = o[RESPONSE_ENVELOPE_KEY];
        if (v != null) {
            out.responseEnvelopeType = Array.isArray(v) ? 'array' : typeof v;
            if (typeof v === 'string') {
                out.responsePreview = v.slice(0, 160);
            } else if (typeof v === 'object' && v && !Array.isArray(v)) {
                out.responseKeys = Object.keys(v as object).slice(0, 12);
            }
        }
    }

    if (!coerced.length && response != null) {
        try {
            out.serializedPreview = JSON.stringify(response).slice(0, 480);
        } catch {
            out.serializedPreview = '[unserializable]';
        }
    }

    return out;
}

export function structuredParseErrorDetail(error: unknown): Record<string, unknown> {
    if (error instanceof StructuredLlmParseError) {
        return { error: error.message, ...error.debug };
    }
    return { error: error instanceof Error ? error.message : String(error) };
}
