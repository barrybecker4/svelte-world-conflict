import type { GameState, Company } from '#lib/game/types.js';
import { applyBlackSwanAndBankruptcy } from './applyPeriodicBlackSwan';
import { getCalendarYearFromGameDate, getGameCurrentDate } from './gameCurrentDate';
import { applyEventLogChecks, buildInitialResult, updatePolicyDebugLog } from './periodicChecksHelpers';
import type { PeriodicChecksResult, PeriodicChecksState } from './periodicChecksTypes';

export type { PeriodicChecksResult, PeriodicChecksState } from './periodicChecksTypes';

export function runPeriodicGameChecks(
    gameStateData: GameState | null,
    company: Company | null,
    state: PeriodicChecksState
): PeriodicChecksResult {
    const now = Date.now();
    const shouldLogPolicy = now - state.lastPolicyDebugLog > 30000;
    const result = buildInitialResult(state);

    if (!gameStateData || !company) {
        const message = `[runPeriodicGameChecks] Waiting for state: gameStateData=${!!gameStateData}, company=${!!company}`;
        updatePolicyDebugLog(shouldLogPolicy, now, result, message);
        return result;
    }

    applyBlackSwanAndBankruptcy(state, company, gameStateData, result);
    applyEventLogChecks(gameStateData, company, state, result);

    const acknowledgedYear = state.lastAcknowledgedSharePriceWarningYear;
    if (result.stockPriceWarningEvent && acknowledgedYear != null) {
        const calendarYear = getCalendarYearFromGameDate(getGameCurrentDate(gameStateData));
        if (calendarYear != null && calendarYear <= acknowledgedYear) {
            result.stockPriceWarningEvent = null;
        }
    }

    updatePolicyDebugLog(shouldLogPolicy, now, result, '');

    return result;
}
