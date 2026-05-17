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

export function parseImageTag(narrative: string): { clean: string; prompt: string | null } {
    let prompt: string | null = null;

    const closedRe = /<IMAGE>\s*([\s\S]*?)\s*<\/IMAGE>/gi;
    let clean = narrative.replace(closedRe, (_, inner: string) => {
        const p = extractPromptFromJsonish(inner);
        if (p) prompt = p;
        return '';
    });

    const orphanRe = /<IMAGE>[\s\S]*?(?:<\/IMAGE>|$)/gi;
    clean = clean.replace(orphanRe, (block) => {
        const inner = block.replace(/^<IMAGE>\s*/i, '').replace(/<\/IMAGE>\s*$/i, '');
        const p = extractPromptFromJsonish(inner);
        if (p) prompt = p;
        return '';
    });

    clean = clean
        .split('\n')
        .filter((line) => !/^\s*<IMAGE>/i.test(line))
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

    return { clean, prompt };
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
