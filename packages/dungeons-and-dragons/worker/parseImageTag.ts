function extractPromptFromJsonish(inner: string): string | null {
    const trimmed = inner.trim();
    if (!trimmed) return null;
    try {
        const o = JSON.parse(trimmed) as { prompt?: unknown };
        if (typeof o.prompt === 'string' && o.prompt.length) return o.prompt;
    } catch {
        /* fall through */
    }
    const m = trimmed.match(/["']?prompt["']?\s*:\s*["']([^"']+)["']/i);
    if (m?.[1]) return m[1];
    const m2 = trimmed.match(/prompt["']?\s*:\s*([^"}\]]+)/i);
    if (m2?.[1]) return m2[1].trim().replace(/^["']|["']$/g, '');
    return null;
}

/** Unclosed or oversized IMAGE blocks often wrap the whole LLM stream by mistake. */
const MAX_IMAGE_TAG_BODY_CHARS = 800;
const PROMPT_LEAK_INNER = /RELEVANT RULES:|RECENT CHAT:|PLAYER TURN\(S\):/;

function innerLooksLikeMisplacedStream(inner: string): boolean {
    return inner.length > MAX_IMAGE_TAG_BODY_CHARS || PROMPT_LEAK_INNER.test(inner);
}

export function parseImageTag(narrative: string): { clean: string; prompt: string | null } {
    let prompt: string | null = null;

    const closedRe = /<IMAGE>\s*([\s\S]*?)\s*<\/IMAGE>/gi;
    let clean = narrative.replace(closedRe, (_, inner: string) => {
        const p = extractPromptFromJsonish(inner);
        if (p) prompt = p;
        if (innerLooksLikeMisplacedStream(inner)) {
            return `\n${inner}\n`;
        }
        return '\n';
    });

    const trailing = /<IMAGE>\s*([\s\S]{0,1200}?)\s*$/i.exec(clean);
    if (trailing) {
        const inner = trailing[1] ?? '';
        const start = trailing.index ?? 0;
        if (innerLooksLikeMisplacedStream(inner)) {
            const p = extractPromptFromJsonish(inner.slice(0, 400));
            if (p) prompt = p;
            clean = `${clean.slice(0, start).trimEnd()}\n${inner}`.trim();
        } else {
            const p = extractPromptFromJsonish(inner);
            if (p) prompt = prompt ?? p;
            clean = clean.slice(0, start).trimEnd();
        }
    }

    if (/^\s*<IMAGE>/i.test(clean) && PROMPT_LEAK_INNER.test(clean)) {
        clean = clean.replace(/^\s*<IMAGE>\s*/i, '').trimStart();
    }

    clean = clean
        .split('\n')
        .filter((line) => !/^\s*<IMAGE>/i.test(line))
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

    return { clean, prompt };
}

/** When parseImageTag leaves nothing, peel tags without swallowing the stream. */
export function recoverNarrationAfterImageParse(raw: string): string {
    const parsed = parseImageTag(raw);
    if (parsed.clean.trim()) return parsed.clean;
    return raw
        .replace(/^\s*<IMAGE>\s*/i, '')
        .replace(/^\s*\{[\s\S]*?["']prompt["'][\s\S]*?\}\s*\n?/i, '')
        .trim();
}

export function batchNarrativeTokens(text: string, batchSize = 10): string[] {
    const words = text.split(/(\s+)/);
    const batches: string[] = [];
    let current = '';
    let count = 0;
    for (const w of words) {
        current += w;
        if (w.trim()) count++;
        if (count >= batchSize) {
            batches.push(current);
            current = '';
            count = 0;
        }
    }
    if (current) batches.push(current);
    return batches.length ? batches : [text];
}
