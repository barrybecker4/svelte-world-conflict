const MIN_CHARS_FOR_SENTENCE_PARAGRAPHS = 100;

function collapseExcessBlankLines(text: string): string {
    return text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n');
}

function splitSentences(text: string): string[] {
    return text
        .split(/(?<=[.!?])(?<![.!?][.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
}

function endsWithCompleteSentence(text: string): boolean {
    return /[.!?]["']?\s*$/.test(text.trim());
}

function paragraphizeStreaming(sentences: string[], trimmed: string): string {
    const complete = endsWithCompleteSentence(trimmed) ? sentences : sentences.slice(0, -1);
    const pending = endsWithCompleteSentence(trimmed) ? '' : (sentences[sentences.length - 1] ?? '');
    const body = complete.join('\n\n');
    if (!pending) return body;
    if (!body) return pending;
    return `${body}\n\n${pending}`;
}

/** Ensure player-facing DM prose uses blank-line paragraph breaks. */
export function normalizeDmNarrationParagraphs(
    text: string,
    options?: { streaming?: boolean }
): string {
    if (!text) return text;

    const normalized = collapseExcessBlankLines(text);
    if (/\n\s*\n/.test(normalized)) {
        return normalized.trimEnd();
    }

    const trimmed = normalized.trim();
    if (trimmed.length < MIN_CHARS_FOR_SENTENCE_PARAGRAPHS) {
        return options?.streaming ? normalized : trimmed;
    }

    const sentences = splitSentences(trimmed);
    if (sentences.length <= 1) {
        return options?.streaming ? normalized : trimmed;
    }

    if (options?.streaming) {
        return paragraphizeStreaming(sentences, trimmed);
    }

    return sentences.join('\n\n');
}
