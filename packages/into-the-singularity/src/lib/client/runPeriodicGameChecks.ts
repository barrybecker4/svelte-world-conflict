import { logger } from 'multiplayer-framework/shared';
import type { GameState, Company, ActiveEvent } from '$lib/game/types';

export interface PeriodicChecksState {
    lastEventCount: number;
    lastPolicyDebugLog: number;
    policyQuestionsPrompted: Set<string>;
    previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null;
}

export interface PeriodicChecksResult {
    blackSwanEvent: ActiveEvent | null;
    bankruptCompany: Company | null;
    showPolicyModal: boolean;
    lastEventCount: number;
    previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null;
    lastPolicyDebugLog: number;
}

function hasPlayerVoted(pq: { votes: Map<string, unknown> | Record<string, unknown>; resolved: boolean }, playerId: string | null): boolean {
    if (!playerId || pq.resolved) return true;
    const votes = pq.votes;
    return votes instanceof Map ? votes.has(playerId) : playerId in (votes || {});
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
        showPolicyModal: false,
        lastEventCount: state.lastEventCount,
        previousCompanyStatus: state.previousCompanyStatus,
        lastPolicyDebugLog: state.lastPolicyDebugLog
    };

    if (!gameStateData || !company) {
        if (shouldLogPolicy) {
            logger.info(
                `[runPeriodicGameChecks] Waiting for state: gameStateData=${!!gameStateData}, company=${!!company}`
            );
            result.lastPolicyDebugLog = now;
        }
        return result;
    }

    const currentEventCount = gameStateData.macro.activeEvents.length;
    if (currentEventCount > state.lastEventCount) {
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

    const pending = gameStateData.macro.pendingPolicyQuestions;
    if (pending?.length || shouldLogPolicy) {
        result.lastPolicyDebugLog = now;
        const unresolved = pending?.filter((pq: { resolved: boolean }) => !pq.resolved) ?? [];
        const firstUnvoted = unresolved.find((pq: { votes: Map<string, unknown> | Record<string, unknown>; resolved: boolean }) =>
            !hasPlayerVoted(pq, playerId)
        );
        logger.info(
            `[runPeriodicGameChecks] pending=${pending?.length ?? 0}, unresolved=${unresolved.length}, ` +
                `playerId=${playerId ?? 'null'}, companyStatus=${company?.status ?? 'n/a'}, ` +
                `firstUnvoted=${firstUnvoted?.question?.id ?? 'none'}`
        );
    }

    if (pending?.length && playerId && company.status === 'active') {
        const firstUnvoted = pending.find((pq: { resolved: boolean; votes: Map<string, unknown> | Record<string, unknown> }) => {
            if (pq.resolved) return false;
            return !hasPlayerVoted(pq, playerId);
        });
        if (firstUnvoted && !state.policyQuestionsPrompted.has(firstUnvoted.question.id)) {
            state.policyQuestionsPrompted.add(firstUnvoted.question.id);
            result.showPolicyModal = true;
            logger.info(`[runPeriodicGameChecks] Opening policy modal for question "${firstUnvoted.question.id}"`);
        }
    }

    return result;
}
