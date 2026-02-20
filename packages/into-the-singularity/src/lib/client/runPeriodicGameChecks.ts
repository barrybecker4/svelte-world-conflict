import { logger } from 'multiplayer-framework/shared';
import type { GameState, Company, ActiveEvent, PendingPolicyQuestion, GameEvent } from '$lib/game/types';

export interface PeriodicChecksState {
    lastEventCount: number;
    lastPolicyDebugLog: number;
    policyQuestionsPrompted: Set<string>;
    previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null;
    seenSharePriceWarningIds: Set<string>;
    seenBankruptcyEventIds: Set<string>;
}

export interface PeriodicChecksResult {
    blackSwanEvent: ActiveEvent | null;
    bankruptCompany: Company | null;
    otherPlayerBankruptEvent: GameEvent | null;
    stockPriceWarningEvent: GameEvent | null;
    showPolicyModal: boolean;
    lastEventCount: number;
    previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null;
    lastPolicyDebugLog: number;
}

function hasPlayerVoted(pq: PendingPolicyQuestion, playerId: string | null): boolean {
    if (!playerId || pq.resolved) return true;
    return pq.votes.has(playerId);
}

function getFirstUnvotedPendingQuestion(
    pending: PendingPolicyQuestion[] | undefined,
    playerId: string | null
): PendingPolicyQuestion | undefined {
    const unresolved = pending?.filter(pq => !pq.resolved) ?? [];
    return unresolved.find(pq => !hasPlayerVoted(pq, playerId));
}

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

    const result: PeriodicChecksResult = {
        blackSwanEvent: null,
        bankruptCompany: null,
        otherPlayerBankruptEvent: null,
        stockPriceWarningEvent: null,
        showPolicyModal: false,
        lastEventCount: state.lastEventCount,
        previousCompanyStatus: state.previousCompanyStatus,
        lastPolicyDebugLog: state.lastPolicyDebugLog
    };

    if (!gameStateData || !company) {
        if (shouldLogPolicy) {
            logger.debug(
                `[runPeriodicGameChecks] Waiting for state: gameStateData=${!!gameStateData}, company=${!!company}`
            );
            result.lastPolicyDebugLog = now;
        }
        return result;
    }

    const currentEventCount = gameStateData.macro.activeEvents.length;
    // lastEventCount < 0 = uninitialized (first sync) - don't show pre-existing events on join-in-progress
    if (state.lastEventCount >= 0 && currentEventCount > state.lastEventCount) {
        const newEvents = gameStateData.macro.activeEvents.slice(state.lastEventCount);
        if (newEvents.length > 0) {
            result.blackSwanEvent = newEvents[0];
        }
    }
    result.lastEventCount = currentEventCount;

    const currentStatus = company.status;
    if (state.previousCompanyStatus === 'active' && currentStatus === 'bankrupt') {
        result.bankruptCompany = company;
    }
    result.previousCompanyStatus = currentStatus;

    const eventLog = gameStateData.eventLog ?? [];
    const SHARE_PRICE_WARNING_THRESHOLD = 0.99;
    const unseenWarning = eventLog.find(
        (e: GameEvent) =>
            e.type === 'share_price_warning' && e.companyId === company.id && !state.seenSharePriceWarningIds.has(e.id)
    );
    if (unseenWarning && company.sharePrice < SHARE_PRICE_WARNING_THRESHOLD) {
        state.seenSharePriceWarningIds.add(unseenWarning.id);
        result.stockPriceWarningEvent = unseenWarning;
    } else if (unseenWarning) {
        state.seenSharePriceWarningIds.add(unseenWarning.id);
    }

    const unseenOtherBankruptcy = eventLog.find(
        (e: GameEvent) =>
            e.type === 'company_bankrupt' &&
            e.companyId != null &&
            e.companyId !== company.id &&
            !state.seenBankruptcyEventIds.has(e.id)
    );
    if (unseenOtherBankruptcy) {
        state.seenBankruptcyEventIds.add(unseenOtherBankruptcy.id);
        // Show notification based on the event alone so human player bankruptcies are always
        // notified (company may not be in our companies map or status can lag on broadcast).
        const thatCompany = gameStateData.companies?.get?.(unseenOtherBankruptcy.companyId!);
        if (thatCompany == null || thatCompany.status === 'bankrupt') {
            result.otherPlayerBankruptEvent = unseenOtherBankruptcy;
        }
    }

    const pending = gameStateData.macro.pendingPolicyQuestions;
    const firstUnvoted = getFirstUnvotedPendingQuestion(pending, playerId);
    const unresolvedCount = pending?.filter(pq => !pq.resolved).length ?? 0;

    if (pending?.length || shouldLogPolicy) {
        result.lastPolicyDebugLog = now;
        logger.debug(
            `[runPeriodicGameChecks] pending=${pending?.length ?? 0}, unresolved=${unresolvedCount}, ` +
                `playerId=${playerId ?? 'null'}, companyStatus=${company?.status ?? 'n/a'}, ` +
                `firstUnvoted=${firstUnvoted?.question?.id ?? 'none'}`
        );
    }

    if (
        pending?.length &&
        playerId &&
        company.status === 'active' &&
        firstUnvoted &&
        !state.policyQuestionsPrompted.has(firstUnvoted.question.id)
    ) {
        state.policyQuestionsPrompted.add(firstUnvoted.question.id);
        result.showPolicyModal = true;
        logger.info(`[runPeriodicGameChecks] Opening policy modal for question "${firstUnvoted.question.id}"`);
    }

    return result;
}
