import type { WebHockeyState } from '$lib/game/entities/gameTypes';

/** Outcome of applying Goal attribution to match scores. */
export type GoalScoringResult =
    | { kind: 'ignored' }
    | { kind: 'scored'; matchEnded: boolean };

/**
 * Apply score for a Goal into `goalSlot` with `lastTouchSlot` attribution.
 * Mutates scores when attributed. Ignored when last-touch is missing or eliminated.
 */
export function applyGoalScoring(
    state: WebHockeyState,
    goalSlot: number,
    lastTouchSlot: number | null
): GoalScoringResult {
    const activeSlots = state.players
        .map(p => p.slotIndex)
        .filter(s => !state.eliminated.includes(s));

    if (lastTouchSlot === null || state.eliminated.includes(lastTouchSlot)) {
        return { kind: 'ignored' };
    }

    const n = activeSlots.length;

    if (n <= 2) {
        // Classic: scorer is opponent of goal owner if own-goal, else last-touch if into opponent
        if (lastTouchSlot === goalSlot) {
            const other = activeSlots.find(s => s !== goalSlot);
            if (other !== undefined) {
                state.scores[other] = (state.scores[other] ?? 0) + 1;
            }
        } else {
            state.scores[lastTouchSlot] = (state.scores[lastTouchSlot] ?? 0) + 1;
        }
    } else if (lastTouchSlot === goalSlot) {
        // Own goal: everyone else +1
        for (const s of activeSlots) {
            if (s !== goalSlot) {
                state.scores[s] = (state.scores[s] ?? 0) + 1;
            }
        }
    } else {
        state.scores[lastTouchSlot] = (state.scores[lastTouchSlot] ?? 0) + 1;
        state.scores[goalSlot] = (state.scores[goalSlot] ?? 0) - 1;
    }

    const target = state.gameplaySettings.scoreTo;
    let bestSlot: number | undefined;
    let bestScore = -Infinity;
    for (const s of activeSlots) {
        const sc = state.scores[s] ?? 0;
        if (sc > bestScore) {
            bestScore = sc;
            bestSlot = s;
        }
    }
    if (bestSlot !== undefined && bestScore >= target) {
        state.phase = 'finished';
        state.winnerId = bestSlot;
        return { kind: 'scored', matchEnded: true };
    }
    return { kind: 'scored', matchEnded: false };
}

export function checkMatchEndByElimination(state: WebHockeyState): void {
    if (state.phase === 'finished') return;

    const active = state.players.filter(p => !state.eliminated.includes(p.slotIndex));
    const activeHumans = active.filter(p => !p.isAI);

    // Do not leave the table running on AI alone once every human has left.
    if (activeHumans.length === 0) {
        state.phase = 'finished';
        state.endReason = 'no_humans';
        state.winnerId = undefined;
        return;
    }

    if (active.length < 2) {
        state.phase = 'finished';
        if (active.length === 1) {
            state.winnerId = active[0]!.slotIndex;
        }
    }
}
