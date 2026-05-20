import type { CharacterSheet } from '../src/lib/game/types';

const COMBAT_STATUS_HEADER = /^\s*Combat\s+Status\s*:/i;
const YOU_STATUS_LINE = /^(\s*)You(\s*:.*)$/i;
const HP_ON_LINE = /\bHP\s*(\d+)\s*\/\s*(\d+)/i;

function sheetsForSlots(
    sheets: Record<string, CharacterSheet>,
    slots: number[]
): CharacterSheet[] {
    return slots
        .map((slot) => sheets[String(slot)])
        .filter((s): s is CharacterSheet => Boolean(s));
}

function nameForYouLine(
    statusTail: string,
    presentSheets: CharacterSheet[],
    recentPlayerSlots: number[],
    sheets: Record<string, CharacterSheet>
): string | undefined {
    if (presentSheets.length === 1) return presentSheets[0]!.name;

    const hpMatch = statusTail.match(HP_ON_LINE);
    if (hpMatch) {
        const current = Number(hpMatch[1]);
        const max = Number(hpMatch[2]);
        const byHp = presentSheets.filter(
            (s) => s.hp.current === current && s.hp.max === max
        );
        if (byHp.length === 1) return byHp[0]!.name;
    }

    const recentPresent = recentPlayerSlots
        .map((slot) => sheets[String(slot)])
        .filter((s): s is CharacterSheet => Boolean(s));
    if (recentPresent.length === 1) return recentPresent[0]!.name;

    return presentSheets[0]?.name;
}

/** Rewrite "You:" lines in shared combat status blocks to PC names (log is visible to all players). */
export function normalizeSharedCombatLog(
    narrative: string,
    sheets: Record<string, CharacterSheet>,
    presentSlots: number[],
    recentPlayerSlots: number[] = []
): string {
    if (!/\bYou\s*:/i.test(narrative)) return narrative;

    const presentSheets = sheetsForSlots(sheets, presentSlots);
    if (!presentSheets.length) return narrative;

    const lines = narrative.split('\n');
    let inCombatStatus = false;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        if (COMBAT_STATUS_HEADER.test(line)) {
            inCombatStatus = true;
            continue;
        }
        if (inCombatStatus && line.trim() === '') {
            inCombatStatus = false;
            continue;
        }
        if (!inCombatStatus) continue;

        const match = line.match(YOU_STATUS_LINE);
        if (!match) continue;

        const name = nameForYouLine(match[2]!, presentSheets, recentPlayerSlots, sheets);
        if (name) {
            lines[i] = `${match[1]}${name}${match[2]}`;
        }
    }

    return lines.join('\n');
}
