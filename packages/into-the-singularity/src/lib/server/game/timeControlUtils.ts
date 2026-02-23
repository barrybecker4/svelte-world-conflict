/**
 * Shared time-control helpers (process N days with optional end-year stop).
 * Used by GameRoom and GameLoopService to avoid duplication.
 */

import type { GameLoop } from './GameLoop';
import { getCurrentGameYear } from './gameEndChecks';
import { END_YEAR_OPTIONS } from '$lib/game/constants';

/**
 * Process up to daysToProcess game days, stopping early if end-year condition is reached.
 * Only treats config as end-year when the year is in END_YEAR_OPTIONS (avoids legacy/corrupt values like 2048).
 */
export function processDaysWithEndYearCheck(
    loop: GameLoop,
    daysToProcess: number,
    humanPlayerIds: Set<string> | undefined
): void {
    const state = loop.getState();
    const ec = state.config?.endCondition;
    const endYear =
        ec?.type === 'endYear' &&
        typeof ec.year === 'number' &&
        (END_YEAR_OPTIONS as readonly number[]).includes(ec.year)
            ? ec.year
            : null;

    for (let i = 0; i < daysToProcess; i++) {
        loop.processDayTick(humanPlayerIds);
        if (endYear != null && getCurrentGameYear(loop.getState()) >= endYear) break;
    }
}
