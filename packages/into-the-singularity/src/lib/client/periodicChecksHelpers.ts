import { logger } from 'multiplayer-framework/shared';
import type { Company, ActiveEvent, PendingPolicyQuestion, GameEvent, MacroState } from '$lib/game/types';
import { SHARE_PRICE_WARNING_BASELINE_RATIO } from '$lib/game/constants/bitcoinConstants';
import { getBaselineSharePriceForWarning } from '$lib/game/company/purchasingPower';
import {
    appendWorldEventDialogsFromLog,
    appendBlackSwanFallbackFromLog,
    appendSingularityFallbackFromLog
} from './blackSwanFromEventLog';

export interface PeriodicChecksState {
    lastEventCount: number;
    lastPolicyDebugLog: number;
    policyQuestionsPrompted: Set<string>;
    previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null;
    seenSharePriceWarningIds: Set<string>;
    /** Game year when user last acknowledged the stock price warning; do not show again until next year or bankruptcy. */
    lastAcknowledgedSharePriceWarningYear?: number | null;
    seenBankruptcyEventIds: Set<string>;
    seenWorldEventDialogIds: Set<string>;
    /** Event ids we have already shown a Black Swan dialog for (avoids duplicate dialogs; used for log fallback). */
    seenBlackSwanDialogEventIds: Set<string>;
}

export interface PeriodicChecksResult {
    blackSwanEvents: ActiveEvent[];
    bankruptCompany: Company | null;
    otherPlayerBankruptEvent: GameEvent | null;
    stockPriceWarningEvent: GameEvent | null;
    showPolicyModal: boolean;
    lastEventCount: number;
    previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null;
    lastPolicyDebugLog: number;
}

export function buildInitialResult(state: PeriodicChecksState): PeriodicChecksResult {
    return {
        blackSwanEvents: [],
        bankruptCompany: null,
        otherPlayerBankruptEvent: null,
        stockPriceWarningEvent: null,
        showPolicyModal: false,
        lastEventCount: state.lastEventCount,
        previousCompanyStatus: state.previousCompanyStatus,
        lastPolicyDebugLog: state.lastPolicyDebugLog
    };
}

export interface BlackSwanResult {
    blackSwanEvents: ActiveEvent[];
    lastEventCount: number;
}

const WORLD_EVENT_DIALOG_IDS = ['bitcoin_standard_approaching', 'bitcoin_standard'] as const;
const WORLD_EVENT_DIALOG_IDS_SET = new Set<string>(WORLD_EVENT_DIALOG_IDS);

export function computeBlackSwanEvents(
    lastEventCount: number,
    currentEventCount: number,
    activeEvents: ActiveEvent[],
    seenBlackSwanDialogEventIds: Set<string>
): BlackSwanResult {
    const nextEventCount = Math.max(lastEventCount, currentEventCount);
    if (lastEventCount < 0) {
        return { blackSwanEvents: [], lastEventCount: nextEventCount };
    }
    const blackSwanEvents = activeEvents.filter(
        (event) =>
            !WORLD_EVENT_DIALOG_IDS_SET.has(event.id) &&
            !seenBlackSwanDialogEventIds.has(event.id)
    );
    return { blackSwanEvents, lastEventCount: nextEventCount };
}

export function computeBankruptCompany(
    previousStatus: 'active' | 'bankrupt' | 'acquired' | null,
    currentStatus: 'active' | 'bankrupt' | 'acquired',
    company: Company
): Company | null {
    if (previousStatus !== 'active' || currentStatus !== 'bankrupt') return null;
    return company;
}

export function findUnseenSharePriceWarning(
    eventLog: GameEvent[],
    companyId: string,
    seenIds: Set<string>
): GameEvent | null {
    const unseen = eventLog.find((event: GameEvent) => {
        if (event.type !== 'share_price_warning' || seenIds.has(event.id)) return false;
        if (event.companyId === companyId) return true;
        const data = event.data as { companyIds?: string[] } | undefined;
        if (Array.isArray(data?.companyIds)) {
            return data.companyIds.includes(companyId);
        }
        return false;
    });
    return unseen ?? null;
}

export function findUnseenOtherBankruptcyEvent(
    eventLog: GameEvent[],
    companyId: string,
    seenIds: Set<string>,
    companiesMap: Map<string, Company> | undefined
): GameEvent | null {
    const event = eventLog.find(
        (ev: GameEvent) =>
            ev.type === 'company_bankrupt' &&
            ev.companyId != null &&
            ev.companyId !== companyId &&
            !seenIds.has(ev.id)
    );
    if (!event) return null;
    const companies = companiesMap ?? new Map<string, Company>();
    const thatCompany = companies.get(event.companyId!);
    if (thatCompany != null && thatCompany.status !== 'bankrupt') return null;
    return event;
}

function hasPlayerVoted(pendingQuestion: PendingPolicyQuestion, playerId: string | null): boolean {
    if (!playerId || pendingQuestion.resolved) return true;
    const votes = pendingQuestion.votes;
    if (votes instanceof Map) return votes.has(playerId);
    const votesRecord = votes ?? {};
    return playerId in votesRecord;
}

export function getFirstUnvotedPendingQuestion(
    pending: PendingPolicyQuestion[] | undefined,
    playerId: string | null
): PendingPolicyQuestion | undefined {
    const unresolved = pending?.filter(question => !question.resolved) ?? [];
    return unresolved.find(question => !hasPlayerVoted(question, playerId));
}

export function shouldShowPolicyModal(
    pending: PendingPolicyQuestion[] | undefined,
    playerId: string | null,
    companyStatus: string,
    firstUnvoted: PendingPolicyQuestion | undefined,
    policyQuestionsPrompted: Set<string>
): boolean {
    if (!pending?.length || !playerId) return false;
    if (companyStatus !== 'active' || !firstUnvoted) return false;
    const questionId = firstUnvoted.question.id;
    if (policyQuestionsPrompted.has(questionId)) return false;
    return true;
}

export function updatePolicyDebugLog(
    shouldLogPolicy: boolean,
    now: number,
    result: { lastPolicyDebugLog: number },
    logMessage: string
): void {
    result.lastPolicyDebugLog = now;
    if (!shouldLogPolicy) return;
    logger.debug(logMessage);
}

const SHARE_PRICE_WARNING_THRESHOLD = 0.99;

export interface PeriodicChecksResultMutable {
    blackSwanEvents: ActiveEvent[];
    lastEventCount: number;
    bankruptCompany: Company | null;
    previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null;
    otherPlayerBankruptEvent: GameEvent | null;
    stockPriceWarningEvent: GameEvent | null;
}

export interface PeriodicChecksStateRef {
    lastEventCount: number;
    previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null;
    seenSharePriceWarningIds: Set<string>;
    seenBankruptcyEventIds: Set<string>;
    seenWorldEventDialogIds: Set<string>;
    seenBlackSwanDialogEventIds: Set<string>;
}

function getGameStartDate(config: { startDate?: Date | string } | undefined): Date | null {
    const startDate = config?.startDate;
    if (!startDate) return null;
    return typeof startDate === 'string' ? new Date(startDate) : startDate;
}

export function applyBlackSwanAndBankruptcy(
    state: PeriodicChecksStateRef,
    company: Company,
    gameStateData: {
        macro: {
            activeEvents: ActiveEvent[];
            monetaryStandard?: string;
            pendingCascades?: { eventId: string; triggerDate: Date }[];
        };
        eventLog?: GameEvent[];
        config?: { startDate?: Date | string };
    },
    result: PeriodicChecksResultMutable
): void {
    const macro = gameStateData.macro;
    const activeEvents = macro.activeEvents;
    const blackSwanResult = computeBlackSwanEvents(
        state.lastEventCount,
        activeEvents.length,
        activeEvents,
        state.seenBlackSwanDialogEventIds
    );
    result.blackSwanEvents = [...blackSwanResult.blackSwanEvents];
    result.lastEventCount = blackSwanResult.lastEventCount;
    for (const event of blackSwanResult.blackSwanEvents) {
        state.seenBlackSwanDialogEventIds.add(event.id);
    }

    const eventLog = gameStateData.eventLog ?? [];
    const gameStartDate = getGameStartDate(gameStateData.config);

    appendWorldEventDialogsFromLog(eventLog, gameStartDate, macro, state, result);
    appendBlackSwanFallbackFromLog(eventLog, gameStartDate, activeEvents, state, result);
    appendSingularityFallbackFromLog(eventLog, gameStartDate, state, result);

    const currentStatus = company.status;
    result.bankruptCompany = computeBankruptCompany(
        state.previousCompanyStatus,
        currentStatus,
        company
    );
    result.previousCompanyStatus = currentStatus;
}

export function applyEventLogChecks(
    gameStateData: {
        eventLog?: GameEvent[];
        companies?: Map<string, Company>;
        macro?: MacroState;
        currentDate?: Date;
    },
    company: Company,
    state: PeriodicChecksStateRef,
    result: PeriodicChecksResultMutable
): void {
    const eventLog = gameStateData.eventLog ?? [];
    const sharePriceWarning = findUnseenSharePriceWarning(eventLog, company.id, state.seenSharePriceWarningIds);
    if (sharePriceWarning) {
        const macro = gameStateData.macro;
        const currentDate = gameStateData.currentDate ?? new Date();
        const isBitcoinStandard = macro?.monetaryStandard === 'bitcoin';
        const baselineSharePrice =
            macro != null
                ? getBaselineSharePriceForWarning(company, macro, currentDate)
                : (company.valuationAtStartOfYear ?? 0) > 0 && (company.sharesOutstanding ?? 0) > 0
                    ? (company.valuationAtStartOfYear ?? 0) / (company.sharesOutstanding ?? 1)
                    : Infinity;
        const stillInDanger = isBitcoinStandard
            ? baselineSharePrice > 0 &&
              company.sharePrice < baselineSharePrice * SHARE_PRICE_WARNING_BASELINE_RATIO
            : company.sharePrice < SHARE_PRICE_WARNING_THRESHOLD;
        if (stillInDanger) {
            for (const ev of eventLog) {
                if (
                    ev.type === 'share_price_warning' &&
                    !state.seenSharePriceWarningIds.has(ev.id)
                ) {
                    if (ev.companyId === company.id) {
                        state.seenSharePriceWarningIds.add(ev.id);
                        continue;
                    }
                    const data = ev.data as { companyIds?: string[] } | undefined;
                    if (Array.isArray(data?.companyIds) && data.companyIds.includes(company.id)) {
                        state.seenSharePriceWarningIds.add(ev.id);
                    }
                }
                if (ev.type === 'share_price_warning' && ev.companyId === company.id) {
                    state.seenSharePriceWarningIds.add(ev.id);
                }
            }
            result.stockPriceWarningEvent = sharePriceWarning;
        } else {
            state.seenSharePriceWarningIds.add(sharePriceWarning.id);
        }
    }
    const otherBankruptcy = findUnseenOtherBankruptcyEvent(
        eventLog,
        company.id,
        state.seenBankruptcyEventIds,
        gameStateData.companies
    );
    if (otherBankruptcy) {
        state.seenBankruptcyEventIds.add(otherBankruptcy.id);
        result.otherPlayerBankruptEvent = otherBankruptcy;
    }
}
