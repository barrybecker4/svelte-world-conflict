const COMBAT_STATUS_HEADER =
    /^\s*(?:#{1,3}[ \t]+|\*{1,2})?Combat[ \t]+Status[ \t]*:?[ \t]*\*{0,2}\s*$/i;

const TRAILING_COMBAT_STATUS =
    /([\s\S]*?\S)\s*\n+\s*(?:#{1,3}[ \t]+|\*{1,2})?Combat[ \t]+Status[ \t]*:?[ \t]*\*{0,2}[\s\S]*$/i;

const COMBAT_STATUS_STAT_LINE =
    /^\s*(?:(?:You|\S[^:]{0,40})\s*:\s*.+|[-*•]\s*.+)$/i;

function hasImageTag(line: string): boolean {
    return /^\s*<IMAGE>/i.test(line);
}

function hasDefeatStatus(trimmed: string): boolean {
    return /defeated|unconscious|bloodied|dead/i.test(trimmed) && !/[.!?]$/.test(trimmed);
}

function hasHpFraction(trimmed: string): boolean {
    return /\d+\s*\/\s*\d+/.test(trimmed) && !/[.!?]$/.test(trimmed);
}

function hasNamedHpLine(trimmed: string): boolean {
    return (
        /^(?:You|[A-Za-z][^\n:]{0,40})\s*:\s*(?:HP\s+)?\d+\s*\/\s*\d+/i.test(trimmed) ||
        /^(?:You|[A-Za-z][^\n:]{0,40})\s*:\s*\d+\s*\/\s*\d+\s+HP/i.test(trimmed)
    );
}

function looksLikeCombatStatLine(line: string, mode: 'block' | 'trailing'): boolean {
    const trimmed = line.trim();
    if (!trimmed) return false;
    if (hasImageTag(line)) return true;
    if (hasDefeatStatus(trimmed)) return true;

    if (mode === 'block') {
        if (/\bHP\b|\bAC\b|\bXP\b|spell\s*slot/i.test(trimmed)) return true;
        if (hasHpFraction(trimmed)) return true;
        return COMBAT_STATUS_STAT_LINE.test(line);
    }

    if (/^[-*•]\s+\S/.test(trimmed) && /\b(?:HP|AC|XP)\b|\d+\s*\/\s*\d+/.test(trimmed)) return true;
    return hasNamedHpLine(trimmed);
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
        if (looksLikeCombatStatLine(line, 'block')) {
            i++;
            continue;
        }
        break;
    }
    return lines.slice(i).join('\n').trimStart();
}

function stripTrailingStatSummaryLines(narrative: string): string {
    const lines = narrative.split('\n');
    let end = lines.length;
    while (end > 0) {
        const line = lines[end - 1]!;
        if (line.trim() === '') {
            end--;
            continue;
        }
        if (looksLikeCombatStatLine(line, 'trailing')) {
            end--;
            continue;
        }
        break;
    }
    if (end === lines.length) return narrative;
    return lines.slice(0, end).join('\n').trimEnd();
}

/** Remove Combat Status HP summary blocks from DM narration shown in chat. */
export function stripCombatStatusBlock(narrative: string): string {
    if (!narrative) return narrative;

    const trailing = narrative.replace(TRAILING_COMBAT_STATUS, '$1');
    if (trailing !== narrative) {
        return trailing.replace(/\n{3,}/g, '\n\n').trimEnd();
    }

    const withoutLeading = stripLeadingCombatStatusBlock(narrative);
    const withoutTrailingStats = stripTrailingStatSummaryLines(withoutLeading);
    return withoutTrailingStats.replace(/\n{3,}/g, '\n\n').trimEnd();
}
