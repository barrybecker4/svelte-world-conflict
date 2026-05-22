export interface SrdChunk {
    id: string;
    source: string;
    section: string;
    text: string;
}

export interface LoreChunk {
    id: string;
    lorePackId: string;
    section: string;
    text: string;
}

const MIN_PARAGRAPH_LENGTH = 40;
const SECTION_LABEL_LENGTH = 60;
const MAX_TEXT_LENGTH = 2000;

/** Split SRD-style markdown into paragraph chunks. Paragraphs shorter than 40 chars are dropped. */
export function chunkText(text: string, source: string): SrdChunk[] {
    const paragraphs = text.split(/\n\n+/).filter((p) => p.trim().length > MIN_PARAGRAPH_LENGTH);
    return paragraphs.map((p, i) => ({
        id: `srd-chunk-${i}`,
        source,
        section: p.slice(0, SECTION_LABEL_LENGTH).replace(/\n/g, ' '),
        text: p.trim().slice(0, MAX_TEXT_LENGTH)
    }));
}

/** Split scenario lore markdown into chunks namespaced by lorePackId. */
export function chunkLoreText(text: string, lorePackId: string): LoreChunk[] {
    const paragraphs = text.split(/\n\n+/).filter((p) => p.trim().length > MIN_PARAGRAPH_LENGTH);
    return paragraphs.map((p, i) => ({
        id: `${lorePackId}-chunk-${i}`,
        lorePackId,
        section: p.slice(0, SECTION_LABEL_LENGTH).replace(/\n/g, ' '),
        text: p.trim().slice(0, MAX_TEXT_LENGTH)
    }));
}
