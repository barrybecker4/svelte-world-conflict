import { normalizeStructuredLlmResponse } from './normalizeStructuredLlmResponse';

/** Pull a JSON object from model text (markdown fences, trailing commas, loose literals). */
export function extractJsonFromText(text: string): unknown {
    const trimmed = stripBom(text.trim());
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const body = (fenced ? fenced[1] : trimmed).trim();
    const candidates = findBalancedJsonObjectCandidates(body);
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

/** Balanced {...} spans, longest first — avoids greedy false matches like `{}\\n{...}`. */
function findBalancedJsonObjectCandidates(body: string): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (let i = 0; i < body.length; i++) {
        if (body[i] !== '{') continue;
        let depth = 0;
        let inString = false;
        let escape = false;
        for (let j = i; j < body.length; j++) {
            const c = body[j];
            if (inString) {
                if (escape) escape = false;
                else if (c === '\\') escape = true;
                else if (c === '"') inString = false;
                continue;
            }
            if (c === '"') {
                inString = true;
                continue;
            }
            if (c === '{') depth++;
            else if (c === '}') {
                depth--;
                if (depth === 0) {
                    const span = body.slice(i, j + 1).trim();
                    if (span && !seen.has(span)) {
                        seen.add(span);
                        out.push(span);
                    }
                    break;
                }
            }
        }
    }
    return out.sort((a, b) => b.length - a.length);
}

function repairMissingCommas(s: string): string {
    // In JSON, a value end (", number, }, ]) can only be followed by , or } or ].
    // If it's followed by a new key (") or a new object/array ({, [), insert the missing comma.
    // Handles both newline-separated and same-line cases.
    return s
        .replace(/(["}\]0-9])([ \t]*\n[ \t]*)(["{[])/g, '$1,$2$3')
        .replace(/(["}\]0-9])([ \t]+)(["{[])/g, '$1,$2$3');
}

function parseJsonLenient(candidate: string): unknown {
    const repaired = repairLooseObjectLiteral(candidate);
    const attempts: Array<() => unknown> = [
        () => JSON.parse(candidate),
        () => JSON.parse(candidate.replace(/,(\s*[}\]])/g, '$1')),
        () => JSON.parse(repairMissingCommas(candidate)),
        () => JSON.parse(repaired),
        () => JSON.parse(repairMissingCommas(repaired)),
        () => {
            const once = JSON.parse(repairMissingCommas(repaired));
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
    out = out
        .replace(/\bTrue\b/g, 'true')
        .replace(/\bFalse\b/g, 'false')
        .replace(/\bNone\b/g, 'null');
    out = out.replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":');
    out = out.replace(/([{,]\s*)'((?:[^'\\]|\\.)*)'\s*:/g, (_, pre, key) => `${pre}"${unescapeSingle(key)}":`);
    out = out.replace(/:\s*'((?:[^'\\]|\\.)*)'(\s*[,}\]])/g, (_, val, tail) => `: "${unescapeSingle(val)}"${tail}`);
    return out;
}

function unescapeSingle(s: string): string {
    return s.replace(/\\'/g, "'").replace(/"/g, '\\"');
}

/** @deprecated Use normalizeStructuredLlmResponse */
export function extractStructuredPayload(response: unknown): unknown {
    return normalizeStructuredLlmResponse(response);
}
