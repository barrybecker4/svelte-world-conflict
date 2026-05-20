/** Normalize Workers AI / LLM stream payloads to plain narrative text. */
export function coerceToNarrativeText(value: unknown): string {
    if (value == null) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (Array.isArray(value)) {
        return value.map(coerceToNarrativeText).join('');
    }
    if (typeof value === 'object') {
        const o = value as Record<string, unknown>;
        for (const key of ['text', 'content', 'response', 'result', 'output', 'message', 'token'] as const) {
            if (o[key] != null) {
                const nested = coerceToNarrativeText(o[key]);
                if (nested) return nested;
            }
        }
        if (o.delta != null) {
            const nested = coerceToNarrativeText(o.delta);
            if (nested) return nested;
        }
        return '';
    }
    return String(value);
}
