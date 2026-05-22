const COMBAT_STATUS_HEADER =
    /^\s*(?:#{1,3}[ \t]+|\*{1,2})?Combat[ \t]+Status[ \t]*:?[ \t]*\*{0,2}\s*$/i;

const TRAILING_COMBAT_STATUS =
    /([\s\S]*?\S)\s*\n+\s*(?:#{1,3}[ \t]+|\*{1,2})?Combat[ \t]+Status[ \t]*:?[ \t]*\*{0,2}[\s\S]*$/i;

const COMBAT_STATUS_STAT_LINE =
    /^\s*(?:(?:You|\S[^:]{0,40})\s*:\s*.+|[-*•]\s*.+)$/i;

function isStatSummaryLine(line: string): boolean {
    const trimmed = line.trim();
    if (!trimmed) return false;
    if (/^\s*<IMAGE>/i.test(line)) return true;
    if (/defeated|unconscious|bloodied|dead/i.test(trimmed) && !/[.!?]$/.test(trimmed)) return true;
    if (/\bHP\b|\bAC\b|\bXP\b|spell\s*slot/i.test(trimmed)) return true;
    if (/\d+\s*\/\s*\d+/.test(trimmed) && !/[.!?]$/.test(trimmed)) return true;
    return COMBAT_STATUS_STAT_LINE.test(line);
}

function stripLeadingCombatStatusBlock(narrative: string): string {
    const lines = narrative.split('\n');
    if (lines.length === 0 || !COMBAT_STATUS_HEADER.test(lines[0]!)) return narrative;

    let i = 1;
    while (i < lines.length) {
        const line = lines[i]!;
        if (line.trim() === '') {
            i++;
            continue;
        }
        if (isStatSummaryLine(line)) {
            i++;
            continue;
        }
        break;
    }
    return lines.slice(i).join('\n').trimStart();
}

/** Remove Combat Status HP summary blocks from DM narration shown in chat. */
export function stripCombatStatusBlock(narrative: string): string {
    if (!narrative) return narrative;

    const trailing = narrative.replace(TRAILING_COMBAT_STATUS, '$1');
    if (trailing !== narrative) {
        return trailing.replace(/\n{3,}/g, '\n\n').trimEnd();
    }

    return stripLeadingCombatStatusBlock(narrative).replace(/\n{3,}/g, '\n\n').trimEnd();
}
