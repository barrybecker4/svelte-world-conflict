export function parseImageTag(narrative: string): { clean: string; prompt: string | null } {
    const re = /<IMAGE>\s*(\{[\s\S]*?\})\s*<\/IMAGE>/gi;
    let prompt: string | null = null;
    const clean = narrative.replace(re, (_, json) => {
        try {
            const o = JSON.parse(json);
            if (o.prompt && typeof o.prompt === 'string') prompt = o.prompt;
        } catch {
            /* ignore */
        }
        return '';
    });
    return { clean: clean.trim(), prompt };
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
