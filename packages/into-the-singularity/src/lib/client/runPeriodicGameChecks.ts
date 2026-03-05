import type { GameState, Company } from '$lib/game/types';
import {
    applyBlackSwanAndBankruptcy,
    applyEventLogChecks,
    buildInitialResult,
    getFirstUnvotedPendingQuestion,
    shouldShowPolicyModal,
    updatePolicyDebugLog,
    type PeriodicChecksState,
    type PeriodicChecksResult
} from './periodicChecksHelpers';

export type { PeriodicChecksState, PeriodicChecksResult } from './periodicChecksHelpers';

/**
 * Run periodic game checks (black swan, bankruptcy, policy modal). Call every 1s.
 */
export function runPeriodicGameChecks(
    gameStateData: GameState | null,
    company: Company | null,
    playerId: string | null,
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

    const ackYear = state.lastAcknowledgedSharePriceWarningYear;
    if (result.stockPriceWarningEvent != null && ackYear != null) {
        const currentYear = gameStateData.currentDate instanceof Date
            ? gameStateData.currentDate.getFullYear()
            : new Date(gameStateData.currentDate).getFullYear();
        if (currentYear <= ackYear) {
            result.stockPriceWarningEvent = null;
        }
    }

    const pending = gameStateData.macro.pendingPolicyQuestions;
    const firstUnvoted = getFirstUnvotedPendingQuestion(pending, playerId);
    const questionId = firstUnvoted?.question?.id;
    updatePolicyDebugLog(shouldLogPolicy, now, result, '');

    if (shouldShowPolicyModal(pending, playerId, company.status, firstUnvoted, state.policyQuestionsPrompted) && questionId) {
        state.policyQuestionsPrompted.add(questionId);
        result.showPolicyModal = true;
    }

    return result;
}
