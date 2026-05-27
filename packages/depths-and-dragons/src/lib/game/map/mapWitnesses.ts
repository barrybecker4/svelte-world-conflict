import type { CharacterSheet, ExplorationMap } from '../types';
import { buildNameSlots, slotsMentionedInTextLoose } from '../party/partyLayoutFromText';
import { hasMovementLanguage } from './mapDirections';

export function anchorLocationForWitnesses(
    map: ExplorationMap,
    witnessingSlots: number[]
): string | undefined {
    const counts = new Map<string, number>();
    for (const slot of witnessingSlots) {
        const locId = map.positions[String(slot)];
        if (locId) counts.set(locId, (counts.get(locId) ?? 0) + 1);
    }
    let best: string | undefined;
    let max = 0;
    for (const [locId, n] of counts) {
        if (n > max) {
            max = n;
            best = locId;
        }
    }
    if (best) return best;
    const keys = Object.keys(map.locations);
    return keys.length > 0 ? keys[0] : undefined;
}

/** Infer which witnessing slots actually travel this turn (split-party aware). */
export function inferMovingWitnessSlots(
    text: string,
    witnessingSlots: number[],
    sheets?: Record<string, CharacterSheet>
): number[] {
    if (witnessingSlots.length <= 1 || !sheets) return witnessingSlots;

    const nameSlots = buildNameSlots(sheets).filter((n) => witnessingSlots.includes(n.slot));
    if (nameSlots.length <= 1) return witnessingSlots;

    const clauses = text
        .split(/\s+while\s+|\s*;\s*|\.\s+(?=[A-Z(])/i)
        .map((s) => s.replace(/\s+/g, ' ').trim())
        .filter((s) => s.length > 0);

    const moving = new Set<number>();
    const staying = new Set<number>();

    const stationaryRe =
        /\b(?:read(?:s|ing)?|stud(?:y|ies|ying)|wait(?:s|ing)?|stay(?:s|ing)?|remain(?:s|ing)?|guard(?:s|ing)?|watch(?:es|ing)?|examine(?:s|ing)?|search(?:es|ing)?|lo(?:ok|oks)(?:\s+at|\s+over)?|open(?:s|ing)?(?:\s+the\s+(?:book|scroll|tome))?)\b/i;

    for (const clause of clauses) {
        const mentioned = slotsMentionedInTextLoose(clause, nameSlots).filter((s) =>
            witnessingSlots.includes(s)
        );
        if (mentioned.length === 0) continue;

        const clauseMoves = hasMovementLanguage(clause);
        const clauseStays = stationaryRe.test(clause) && !clauseMoves;

        const leavingMatch = clause.match(/\bleaving\s+([^.!?]+)/i);
        if (leavingMatch) {
            for (const slot of slotsMentionedInTextLoose(leavingMatch[0], nameSlots)) {
                if (witnessingSlots.includes(slot)) staying.add(slot);
            }
        }

        if (clauseStays) {
            for (const slot of mentioned) staying.add(slot);
            continue;
        }

        if (clauseMoves) {
            for (const slot of mentioned) {
                if (!staying.has(slot)) moving.add(slot);
            }
        }
    }

    if (moving.size > 0 && moving.size < witnessingSlots.length) {
        return [...moving];
    }
    return witnessingSlots;
}
