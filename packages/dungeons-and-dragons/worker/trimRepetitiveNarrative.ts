const MIN_DEDUP_CHARS = 36;

function normalizeParagraph(text: string): string {
    return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function splitParagraphs(narrative: string): string[] {
    return narrative
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean);
}

/**
 * Stops at the first repeated substantial paragraph (common with small fast models).
 */
export function trimRepetitiveNarrative(narrative: string): string {
    const paragraphs = splitParagraphs(narrative);
    if (paragraphs.length < 2) return narrative.trim();

    const seen = new Set<string>();
    const kept: string[] = [];

    for (const paragraph of paragraphs) {
        const key = normalizeParagraph(paragraph);
        if (key.length >= MIN_DEDUP_CHARS && seen.has(key)) {
            break;
        }
        if (key.length >= MIN_DEDUP_CHARS) {
            seen.add(key);
        }
        kept.push(paragraph);
    }

    if (kept.length === paragraphs.length) return narrative.trim();
    return kept.join('\n\n').trim();
}

export function narrativeHasRepeatedParagraph(narrative: string): boolean {
    const trimmed = trimRepetitiveNarrative(narrative);
    return trimmed.length < narrative.trim().length;
}
