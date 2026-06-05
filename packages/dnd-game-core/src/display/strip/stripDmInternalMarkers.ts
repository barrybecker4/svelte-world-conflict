/** Bare <BEGIN> or <BEGIN COMBAT> style directive markers. */
const BEGIN_OR_END_MARKER = /<\/?(?:BEGIN|END)(?:\s+[^>]+)?>/gi;

const SERVER_ROLL_LINE = /^\s*SERVER ROLL[s]?\s*(?:\([^)]*\))?\s*:\s*.+$/gim;

/** Enemy roster blocks the model sometimes emits after <BEGIN COMBAT>. */
const ENEMIES_BLOCK =
    /\s*Enemies:\s*(?:\*\s*[^\n<]+(?:\s*\n\s*\*\s*[^\n<]+)*|\n\s*[*•\-]\s*[^\n<]+(?:\s*\n\s*[*•\-]\s*[^\n<]+)*)/gi;

/** Remove DM-only structural markers leaked into player-facing narration. */
export function stripDmInternalMarkers(narrative: string): string {
    if (!narrative) return narrative;

    let clean = narrative.replace(BEGIN_OR_END_MARKER, '');
    clean = clean.replace(ENEMIES_BLOCK, '');
    clean = clean.replace(SERVER_ROLL_LINE, '');
    clean = clean
        .split('\n')
        .map((line) => line.replace(/[ \t]{2,}/g, ' ').trimEnd())
        .join('\n');
    clean = clean.replace(/\n{3,}/g, '\n\n');
    return clean.trimEnd();
}
