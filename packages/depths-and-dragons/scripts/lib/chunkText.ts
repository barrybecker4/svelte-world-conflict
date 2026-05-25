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
const MIN_MERGED_LENGTH = 200;
const SECTION_LABEL_LENGTH = 60;
const MAX_TEXT_LENGTH = 2000;
const HEADING_RE = /^#{1,3}\s+(.+)$/;

function sectionLabel(heading: string): string {
    return heading.trim().slice(0, SECTION_LABEL_LENGTH);
}

function truncateText(text: string): string {
    return text.trim().slice(0, MAX_TEXT_LENGTH);
}

/** Split SRD-style markdown into paragraph chunks. Paragraphs shorter than 40 chars are dropped. */
export function chunkText(text: string, source: string): SrdChunk[] {
    const paragraphs = text.split(/\n\n+/).filter((p) => p.trim().length > MIN_PARAGRAPH_LENGTH);
    return paragraphs.map((p, i) => ({
        id: `srd-chunk-${i}`,
        source,
        section: p.slice(0, SECTION_LABEL_LENGTH).replace(/\n/g, ' '),
        text: truncateText(p)
    }));
}

interface MarkdownSection {
    heading: string;
    body: string;
}

function parseMarkdownSections(markdown: string): MarkdownSection[] {
    const sections: MarkdownSection[] = [];
    let currentHeading = 'SRD';
    let bodyLines: string[] = [];

    const flush = (): void => {
        const body = bodyLines.join('\n').trim();
        if (body.length > 0) {
            sections.push({ heading: currentHeading, body });
        }
        bodyLines = [];
    };

    for (const line of markdown.split('\n')) {
        const headingMatch = HEADING_RE.exec(line);
        if (headingMatch) {
            flush();
            currentHeading = headingMatch[1]!.trim();
            continue;
        }
        bodyLines.push(line);
    }
    flush();
    return sections;
}

function mergeParagraphs(paragraphs: string[]): string[] {
    const merged: string[] = [];
    let buffer = '';

    const pushBuffer = (): void => {
        const trimmed = buffer.trim();
        if (trimmed.length >= MIN_PARAGRAPH_LENGTH) {
            merged.push(trimmed);
        }
        buffer = '';
    };

    for (const paragraph of paragraphs) {
        const trimmed = paragraph.trim();
        if (trimmed.length < MIN_PARAGRAPH_LENGTH) continue;

        if (!buffer) {
            buffer = trimmed;
            continue;
        }

        const combined = `${buffer}\n\n${trimmed}`;
        if (buffer.length < MIN_MERGED_LENGTH && combined.length <= MAX_TEXT_LENGTH) {
            buffer = combined;
        } else {
            pushBuffer();
            buffer = trimmed;
        }
    }
    pushBuffer();
    return merged;
}

/** Split full SRD markdown by headings; merge small paragraphs within each section. */
export function chunkMarkdownSrd(markdown: string, source = 'SRD 5.2'): SrdChunk[] {
    const sections = parseMarkdownSections(markdown);
    const chunks: SrdChunk[] = [];

    for (const { heading, body } of sections) {
        const paragraphs = body.split(/\n\n+/);
        for (const text of mergeParagraphs(paragraphs)) {
            chunks.push({
                id: `srd-chunk-${chunks.length}`,
                source,
                section: sectionLabel(heading),
                text: truncateText(text)
            });
        }
    }

    return chunks;
}

/** Split scenario lore markdown into chunks namespaced by lorePackId. */
export function chunkLoreText(text: string, lorePackId: string): LoreChunk[] {
    const paragraphs = text.split(/\n\n+/).filter((p) => p.trim().length > MIN_PARAGRAPH_LENGTH);
    return paragraphs.map((p, i) => ({
        id: `${lorePackId}-chunk-${i}`,
        lorePackId,
        section: p.slice(0, SECTION_LABEL_LENGTH).replace(/\n/g, ' '),
        text: truncateText(p)
    }));
}
