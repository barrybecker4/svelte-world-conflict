/**
 * Shared time-control helpers (process N days with optional end-year stop).
 * Used by GameRoom and GameLoopService to avoid duplication.
 */

import type { GameLoop } from './GameLoop';
import { getCurrentGameYear } from './gameEndChecks';

/**
 * Process up to daysToProcess game days, stopping early if end-year condition is reached.
 */
export function processDaysWithEndYearCheck(
    loop: GameLoop,
    daysToProcess: number,
    humanPlayerIds: Set<string> | undefined
): void {
    const state = loop.getState();
    const endYear = state.config?.endCondition?.type === 'endYear' ? state.config.endCondition.year : null;

    for (let i = 0; i < daysToProcess; i++) {
        loop.processDayTick(humanPlayerIds);
        if (endYear != null && getCurrentGameYear(loop.getState()) >= endYear) break;
    }
}
