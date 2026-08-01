import type { MatchwiseCard, MatchwiseGameState } from './types';
import { findAllMatches } from './logic';

/** Project a triad for partial reveal: two lowest card ids shown, highest as null (?). */
export function projectPartialTriad(
    cardIds: [string, string, string]
): [string, string, null] {
    const sorted = [...cardIds].sort();
    return [sorted[0]!, sorted[1]!, null];
}

export function projectPartialTriadCards(
    cards: [MatchwiseCard, MatchwiseCard, MatchwiseCard]
): [MatchwiseCard, MatchwiseCard, null] {
    const sorted = [...cards].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return [sorted[0]!, sorted[1]!, null];
}

/** Prefer a valid board triad with max overlap with selectedIds; stable by sorted ids. */
export function pickCoachingTriad(
    state: MatchwiseGameState,
    selectedIds: string[]
): [string, string, string] | null {
    const matches = findAllMatches(state);
    if (matches.length === 0) return null;

    const selected = new Set(selectedIds);
    let best = matches[0]!;
    let bestOverlap = -1;

    for (const match of matches) {
        const overlap = match.filter(id => selected.has(id)).length;
        if (overlap > bestOverlap) {
            bestOverlap = overlap;
            best = match;
            continue;
        }
        if (overlap === bestOverlap) {
            const a = match.join(',');
            const b = best.join(',');
            if (a < b) best = match;
        }
    }
    return best;
}

/** One card id from some valid triad (for nudge highlight); lowest id for stability. */
export function pickNudgeCardId(state: MatchwiseGameState): string | null {
    const match = findAllMatches(state)[0];
    if (!match) return null;
    return [...match].sort()[0] ?? null;
}
