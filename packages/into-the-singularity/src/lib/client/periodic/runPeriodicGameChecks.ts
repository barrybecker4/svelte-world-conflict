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

    const acknowledgedYear = state.lastAcknowledgedSharePriceWarningYear;
    if (result.stockPriceWarningEvent && acknowledgedYear != null) {
        const currentDate = gameStateData.currentDate;
        const currentYear =
            currentDate instanceof Date ? currentDate.getFullYear() : new Date(currentDate).getFullYear();
        if (currentYear <= acknowledgedYear) {
            result.stockPriceWarningEvent = null;
        }
    }

    const pendingPolicyQuestions = gameStateData.macro.pendingPolicyQuestions;
    const firstUnvotedQuestion = getFirstUnvotedPendingQuestion(pendingPolicyQuestions, playerId);
    const questionId = firstUnvotedQuestion?.question?.id;
    updatePolicyDebugLog(shouldLogPolicy, now, result, '');

    if (
        shouldShowPolicyModal(
            pendingPolicyQuestions,
            playerId,
            company.status,
            firstUnvotedQuestion,
            state.policyQuestionsPrompted
        ) &&
        questionId
    ) {
        if (!state.policyQuestionsPrompted.has(questionId)) {
            state.policyQuestionsPrompted.add(questionId);
        }
        result.showPolicyModal = true;
    }

    return result;
}
