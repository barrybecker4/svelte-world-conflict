import { coerceToNarrativeText } from './coerceNarrativeText';

export class StructuredLlmParseError extends Error {
    readonly debug: Record<string, unknown>;

    constructor(message: string, debug: Record<string, unknown>) {
        super(message);
        this.name = 'StructuredLlmParseError';
        this.debug = debug;
    }
}

const WRAPPER_KEYS = ['response', 'result', 'output', 'text', 'content', 'message'] as const;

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
        for (const key of WRAPPER_KEYS) {
            const v = o[key];
            if (v == null) continue;
            out[`${key}Type`] = Array.isArray(v) ? 'array' : typeof v;
            if (typeof v === 'string') {
                out[`${key}Preview`] = v.slice(0, 160);
            } else if (typeof v === 'object' && v && !Array.isArray(v)) {
                out[`${key}Keys`] = Object.keys(v as object).slice(0, 12);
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
