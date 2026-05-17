import { coerceToNarrativeText } from './coerceNarrativeText';

/** Pull a JSON object from model text (markdown fences, trailing commas, wrappers). */
export function extractJsonFromText(text: string): unknown {
    const trimmed = stripBom(text.trim());
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const body = (fenced ? fenced[1] : trimmed).trim();
    const candidates = findJsonObjectCandidates(body);
    if (!candidates.length) throw new Error('No JSON object in response');
    let lastError: Error | null = null;
    for (const candidate of candidates) {
        try {
            return parseJsonLenient(candidate);
        } catch (e) {
            lastError = e instanceof Error ? e : new Error(String(e));
        }
    }
    throw lastError ?? new Error('No JSON object in response');
}

function stripBom(s: string): string {
    return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

/** Prefer the largest {...} span; also try from each leading brace. */
function findJsonObjectCandidates(body: string): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    const push = (s: string) => {
        const t = s.trim();
        if (t && !seen.has(t)) {
            seen.add(t);
            out.push(t);
        }
    };
    const global = body.match(/\{[\s\S]*\}/);
    if (global) push(global[0]);
    for (let i = 0; i < body.length; i++) {
        if (body[i] !== '{') continue;
        const slice = body.slice(i);
        const m = slice.match(/^\{[\s\S]*\}/);
        if (m) push(m[0]);
    }
    return out;
}

function parseJsonLenient(candidate: string): unknown {
    const attempts: Array<() => unknown> = [
        () => JSON.parse(candidate),
        () => JSON.parse(candidate.replace(/,(\s*[}\]])/g, '$1')),
        () => JSON.parse(repairLooseObjectLiteral(candidate)),
        () => {
            const once = JSON.parse(repairLooseObjectLiteral(candidate));
            if (typeof once === 'string') return parseJsonLenient(once.trim());
            return once;
        }
    ];
    let lastError: Error | null = null;
    for (const fn of attempts) {
        try {
            const value = fn();
            if (typeof value === 'string' && value.trim().startsWith('{')) {
                return parseJsonLenient(value.trim());
            }
            return value;
        } catch (e) {
            lastError = e instanceof Error ? e : new Error(String(e));
        }
    }
    throw lastError ?? new Error('Invalid JSON');
}

/** Python/JS-style object literals -> strict JSON. */
function repairLooseObjectLiteral(s: string): string {
    let out = s.trim();
    out = out.replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null');
    out = out.replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":');
    out = out.replace(/([{,]\s*)'((?:[^'\\]|\\.)*)'\s*:/g, (_, pre, key) => `${pre}"${unescapeSingle(key)}":`);
    out = out.replace(/:\s*'((?:[^'\\]|\\.)*)'(\s*[,}\]])/g, (_, val, tail) => `: "${unescapeSingle(val)}"${tail}`);
    return out;
}

function unescapeSingle(s: string): string {
    return s.replace(/\\'/g, "'").replace(/"/g, '\\"');
}

/** Unwrap Workers AI / chat payloads that nest JSON in response/result fields. */
export function extractStructuredPayload(response: unknown): unknown {
    if (response == null) throw new Error('Empty structured LLM response');

    if (typeof response === 'object' && !Array.isArray(response)) {
        const o = response as Record<string, unknown>;
        if (Array.isArray(o.deltas) || Array.isArray(o.events)) return o;
    }

    const coerced =
        typeof response === 'string' ? response : coerceToNarrativeText(response);
    if (coerced.trim()) {
        try {
            const parsed = extractJsonFromText(coerced);
            return unwrapBookkeepingEnvelope(parsed);
        } catch {
            /* try structural unwrap below */
        }
    }

    if (typeof response === 'object' && !Array.isArray(response)) {
        const o = response as Record<string, unknown>;
        for (const key of ['response', 'result', 'output', 'text', 'content', 'message']) {
            const v = o[key];
            if (v == null) continue;
            if (typeof v === 'string') {
                try {
                    return unwrapBookkeepingEnvelope(extractJsonFromText(v));
                } catch {
                    continue;
                }
            }
            if (typeof v === 'object') {
                try {
                    return extractStructuredPayload(v);
                } catch {
                    continue;
                }
            }
        }
    }

    if (typeof response === 'string') {
        return unwrapBookkeepingEnvelope(extractJsonFromText(response));
    }

    throw new Error('No JSON object in structured LLM response');
}

/** If the model wrapped deltas/events under a single extra key, peel one layer. */
function unwrapBookkeepingEnvelope(parsed: unknown): unknown {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return parsed;
    const o = parsed as Record<string, unknown>;
    if (Array.isArray(o.deltas) || Array.isArray(o.events)) return parsed;
    for (const key of ['bookkeeping', 'diff', 'result', 'data', 'output']) {
        const inner = o[key];
        if (inner && typeof inner === 'object') return unwrapBookkeepingEnvelope(inner);
    }
    return parsed;
}
