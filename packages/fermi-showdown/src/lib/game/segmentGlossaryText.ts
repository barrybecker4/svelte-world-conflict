import { FERMI_GLOSSARY, type FermiGlossaryEntry } from './fermiGlossary';

export type GlossarySegment =
    | { kind: 'text'; text: string }
    | { kind: 'term'; text: string; definition: string };

type Match = { start: number; end: number; text: string; definition: string };

function collectMatches(input: string, entries: FermiGlossaryEntry[]): Match[] {
    const matches: Match[] = [];
    for (const entry of entries) {
        const flags = entry.pattern.flags.includes('g') ? entry.pattern.flags : `${entry.pattern.flags}g`;
        const re = new RegExp(entry.pattern.source, flags);
        let m: RegExpExecArray | null;
        while ((m = re.exec(input)) !== null) {
            matches.push({
                start: m.index,
                end: m.index + m[0].length,
                text: m[0],
                definition: entry.definition
            });
        }
    }
    return matches;
}

function selectNonOverlapping(matches: Match[]): Match[] {
    matches.sort((a, b) => {
        if (a.start !== b.start) return a.start - b.start;
        return b.end - b.start - (a.end - a.start);
    });

    const selected: Match[] = [];
    let end = 0;
    for (const m of matches) {
        if (m.start >= end) {
            selected.push(m);
            end = m.end;
        }
    }
    return selected;
}

/** Split copy into plain text and glossary terms for tooltip rendering. */
export function segmentGlossaryText(input: string, entries: FermiGlossaryEntry[] = FERMI_GLOSSARY): GlossarySegment[] {
    if (!input) return [];

    const selected = selectNonOverlapping(collectMatches(input, entries));
    if (selected.length === 0) return [{ kind: 'text', text: input }];

    const segments: GlossarySegment[] = [];
    let pos = 0;
    for (const m of selected) {
        if (m.start > pos) {
            segments.push({ kind: 'text', text: input.slice(pos, m.start) });
        }
        segments.push({ kind: 'term', text: m.text, definition: m.definition });
        pos = m.end;
    }
    if (pos < input.length) {
        segments.push({ kind: 'text', text: input.slice(pos) });
    }
    return segments;
}
