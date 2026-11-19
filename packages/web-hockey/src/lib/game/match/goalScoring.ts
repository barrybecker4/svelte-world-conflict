import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';

/** Outcome of applying Goal attribution to match scores. */
export type GoalScoringResult =
    | { kind: 'ignored' }
    | { kind: 'scored'; matchEnded: boolean };

function activeSlots(state: WebHockeyState): number[] {
    return state.players.map(p => p.slotIndex).filter(s => !state.eliminated.includes(s));
}

function applyTwoPlayerScore(
    state: WebHockeyState,
    goalSlot: number,
    lastTouchSlot: number,
    slots: number[]
): void {
    if (lastTouchSlot === goalSlot) {
        const other = slots.find(s => s !== goalSlot);
        if (other !== undefined) {
            state.scores[other] = (state.scores[other] ?? 0) + 1;
        }
        return;
    }
    state.scores[lastTouchSlot] = (state.scores[lastTouchSlot] ?? 0) + 1;
}

function applyMultiPlayerScore(
    state: WebHockeyState,
    goalSlot: number,
    lastTouchSlot: number,
    slots: number[]
): void {
    if (lastTouchSlot === goalSlot) {
        for (const s of slots) {
            if (s !== goalSlot) {
                state.scores[s] = (state.scores[s] ?? 0) + 1;
            }
        }
        return;
    }
    state.scores[lastTouchSlot] = (state.scores[lastTouchSlot] ?? 0) + 1;
    state.scores[goalSlot] = (state.scores[goalSlot] ?? 0) - 1;
}

function finishIfScoreToReached(state: WebHockeyState, slots: number[]): boolean {
    const target = state.gameplaySettings.scoreTo;
    let bestSlot: number | undefined;
    let bestScore = -Infinity;
    for (const s of slots) {
        const sc = state.scores[s] ?? 0;
        if (sc > bestScore) {
            bestScore = sc;
            bestSlot = s;
        }
    }
    if (bestSlot !== undefined && bestScore >= target) {
        state.phase = 'finished';
        state.winnerId = bestSlot;
        return true;
    }
    return false;
}

/**
 * Apply score for a Goal into `goalSlot` with `lastTouchSlot` attribution.
 * Mutates scores when attributed. Ignored when last-touch is missing or eliminated.
 */
export function applyGoalScoring(
    state: WebHockeyState,
    goalSlot: number,
    lastTouchSlot: number | null
): GoalScoringResult {
    if (lastTouchSlot === null || state.eliminated.includes(lastTouchSlot)) {
        return { kind: 'ignored' };
    }

    const slots = activeSlots(state);
    if (slots.length <= 2) {
        applyTwoPlayerScore(state, goalSlot, lastTouchSlot, slots);
    } else {
        applyMultiPlayerScore(state, goalSlot, lastTouchSlot, slots);
    }

    const matchEnded = finishIfScoreToReached(state, slots);
    return { kind: 'scored', matchEnded };
}
