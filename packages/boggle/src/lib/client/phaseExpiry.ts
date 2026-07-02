import type { GameRecord } from '$lib/game/types';
import { secsUntilPhaseEnd } from '$lib/game/timer';

export type PhaseExpiryFlags = {
    timerExpiredScheduled: boolean;
    resultsExpiredScheduled: boolean;
};

export type PhaseExpiryResult = PhaseExpiryFlags & {
    shouldReload: boolean;
};

export function stepPhaseExpiry(
    game: GameRecord | null,
    flags: PhaseExpiryFlags,
    now = Date.now()
): PhaseExpiryResult {
    if (!game) {
        return { timerExpiredScheduled: false, resultsExpiredScheduled: false, shouldReload: false };
    }

    if (game.boggle.phase === 'PLAYING') {
        if (secsUntilPhaseEnd(game.boggle.phaseEndsAt, now) === 0 && !flags.timerExpiredScheduled) {
            return {
                timerExpiredScheduled: true,
                resultsExpiredScheduled: false,
                shouldReload: true
            };
        }
        return { ...flags, resultsExpiredScheduled: false, shouldReload: false };
    }

    const nextFlags = { ...flags, timerExpiredScheduled: false };
    if (
        game.boggle.phase === 'RESULTS' &&
        secsUntilPhaseEnd(game.boggle.phaseEndsAt, now) === 0 &&
        !flags.resultsExpiredScheduled
    ) {
        return {
            timerExpiredScheduled: false,
            resultsExpiredScheduled: true,
            shouldReload: true
        };
    }
    return { ...nextFlags, shouldReload: false };
}
