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

/**
 * Insert missing commas between JSON values and the next key/value.
 * String-aware so `"sheetId":"0"` is left alone while `"sheetId":0"hp"` is fixed.
 */
export function repairMissingCommas(s: string): string {
    let out = '';
    let inString = false;
    let escape = false;
    let i = 0;
    while (i < s.length) {
        const c = s[i]!;
        if (inString) {
            out += c;
            if (escape) escape = false;
            else if (c === '\\') escape = true;
            else if (c === '"') {
                inString = false;
                i++;
                // Closed a string value/key — insert comma before a following value if needed.
                const wsStart = i;
                while (i < s.length && /[ \t\n\r]/.test(s[i]!)) i++;
                const ws = s.slice(wsStart, i);
                const next = s[i];
                if (next === ':') {
                    // This string was a property key.
                    out += ws;
                    continue;
                }
                if (next === '"' || next === '{' || next === '[') {
                    out += `,${ws}`;
                    continue;
                }
                out += ws;
                continue;
            }
            i++;
            continue;
        }
        if (c === '"') {
            inString = true;
            out += c;
            i++;
            continue;
        }

        // End of a completed value (string already closed above; numbers / true / false / null / } / ]).
        const valueEnd = matchJsonValueEnd(s, i);
        if (valueEnd != null) {
            out += s.slice(i, valueEnd);
            i = valueEnd;
            const wsStart = i;
            while (i < s.length && /[ \t\n\r]/.test(s[i]!)) i++;
            const ws = s.slice(wsStart, i);
            const next = s[i];
            if (next === '"' || next === '{' || next === '[') {
                out += ',';
                out += ws;
                continue;
            }
            out += ws;
            continue;
        }

        out += c;
        i++;
    }
    return out;
}

/** If s[i] starts a JSON literal value, return index just past its end; else null. */
function matchJsonValueEnd(s: string, i: number): number | null {
    if (s.startsWith('true', i) && !/[a-zA-Z0-9_]/.test(s[i + 4] ?? '')) return i + 4;
    if (s.startsWith('false', i) && !/[a-zA-Z0-9_]/.test(s[i + 5] ?? '')) return i + 5;
    if (s.startsWith('null', i) && !/[a-zA-Z0-9_]/.test(s[i + 4] ?? '')) return i + 4;
    if (s[i] === '}' || s[i] === ']') return i + 1;

    // Number: optional sign, digits, optional fraction/exponent.
    if (s[i] === '-' || s[i] === '+' || /[0-9]/.test(s[i]!)) {
        let j = i;
        if (s[j] === '-' || s[j] === '+') j++;
        if (j >= s.length || !/[0-9]/.test(s[j]!)) return null;
        while (j < s.length && /[0-9]/.test(s[j]!)) j++;
        if (s[j] === '.') {
            j++;
            while (j < s.length && /[0-9]/.test(s[j]!)) j++;
        }
        if (s[j] === 'e' || s[j] === 'E') {
            j++;
            if (s[j] === '-' || s[j] === '+') j++;
            while (j < s.length && /[0-9]/.test(s[j]!)) j++;
        }
        return j;
    }
    return null;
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
        .replace(/\bNone\b/g, 'null')
        .replace(/\bundefined\b/g, 'null');
    // Unicode minus / leading plus on numbers (common LLM quirks).
    out = out.replace(/([:\s\[,])\u2212(\d)/g, '$1-$2');
    out = out.replace(/([:\s\[,])\+(\d)/g, '$1$2');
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
