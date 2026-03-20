import { logger } from 'multiplayer-framework/shared';
import type { Company, ActiveEvent, PendingPolicyQuestion, GameEvent, MacroState } from '$lib/game/types';
import { isWorldEventDialogId } from '../constants/worldEventDialogIds';
import {
    appendWorldEventDialogsFromLog,
    appendBlackSwanFallbackFromLog,
    appendSingularityFallbackFromLog
} from '../eventLog';
import { computeSharePriceStillInDanger, isWarningForCompany, markSeenWarningsForCompany } from './sharePriceWarnings';

export interface PeriodicChecksState {
    lastEventCount: number;
    lastPolicyDebugLog: number;
    policyQuestionsPrompted: Set<string>;
    previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null;
    seenSharePriceWarningIds: Set<string>;
    lastAcknowledgedSharePriceWarningYear?: number | null;
    seenBankruptcyEventIds: Set<string>;
    seenWorldEventDialogIds: Set<string>;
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

export function computeBlackSwanEvents(
    lastEventCount: number,
    activeEvents: ActiveEvent[],
    seenBlackSwanDialogEventIds: Set<string>
): BlackSwanResult {
    const nextEventCount = Math.max(lastEventCount, activeEvents.length);
    if (lastEventCount < 0) {
        return { blackSwanEvents: [], lastEventCount: nextEventCount };
    }

    const blackSwanEvents = activeEvents.filter((event) => {
        if (isWorldEventDialogId(event.id)) return false;
        if (seenBlackSwanDialogEventIds.has(event.id)) return false;
        return true;
    });

    return { blackSwanEvents, lastEventCount: nextEventCount };
}

export function computeBankruptCompany(
    previousStatus: 'active' | 'bankrupt' | 'acquired' | null,
    currentStatus: 'active' | 'bankrupt' | 'acquired',
    company: Company
): Company | null {
    if (previousStatus !== 'active') return null;
    if (currentStatus !== 'bankrupt') return null;
    return company;
}

export function findUnseenSharePriceWarning(
    eventLog: GameEvent[],
    companyId: string,
    seenIds: Set<string>
): GameEvent | null {
    const unseen = eventLog.find((event) => {
        if (seenIds.has(event.id)) return false;
        return isWarningForCompany(event, companyId);
    });
    return unseen ?? null;
}

export function findUnseenOtherBankruptcyEvent(
    eventLog: GameEvent[],
    companyId: string,
    seenIds: Set<string>,
    companiesMap: Map<string, Company> | undefined
): GameEvent | null {
    const event = eventLog.find((logEvent) => {
        if (logEvent.type !== 'company_bankrupt') return false;
        if (logEvent.companyId == null) return false;
        if (logEvent.companyId === companyId) return false;
        if (seenIds.has(logEvent.id)) return false;
        return true;
    });
    if (!event) return null;
    const otherCompanyId = event.companyId;
    if (!otherCompanyId) return null;

    const companies = companiesMap ?? new Map<string, Company>();
    const bankruptCompany = companies.get(otherCompanyId);
    if (bankruptCompany != null && bankruptCompany.status !== 'bankrupt') return null;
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
    const unresolved = pending?.filter((question) => !question.resolved) ?? [];
    return unresolved.find((question) => !hasPlayerVoted(question, playerId));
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
    return !policyQuestionsPrompted.has(questionId);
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
    result.bankruptCompany = computeBankruptCompany(state.previousCompanyStatus, currentStatus, company);
    result.previousCompanyStatus = currentStatus;
}

function applySharePriceWarningChecks(
    gameStateData: {
        eventLog?: GameEvent[];
        macro?: MacroState;
        currentDate?: Date;
    },
    company: Company,
    state: PeriodicChecksStateRef,
    result: PeriodicChecksResultMutable
): void {
    const eventLog = gameStateData.eventLog ?? [];
    const sharePriceWarning = findUnseenSharePriceWarning(eventLog, company.id, state.seenSharePriceWarningIds);
    if (!sharePriceWarning) return;

    const currentDate = gameStateData.currentDate ?? new Date();
    const stillInDanger = computeSharePriceStillInDanger(company, gameStateData.macro, currentDate);
    if (!stillInDanger) {
        state.seenSharePriceWarningIds.add(sharePriceWarning.id);
        return;
    }

    markSeenWarningsForCompany(eventLog, company.id, state.seenSharePriceWarningIds);
    result.stockPriceWarningEvent = sharePriceWarning;
}

function applyOtherBankruptcyChecks(
    gameStateData: {
        eventLog?: GameEvent[];
        companies?: Map<string, Company>;
    },
    company: Company,
    state: PeriodicChecksStateRef,
    result: PeriodicChecksResultMutable
): void {
    const eventLog = gameStateData.eventLog ?? [];
    const otherBankruptcy = findUnseenOtherBankruptcyEvent(
        eventLog,
        company.id,
        state.seenBankruptcyEventIds,
        gameStateData.companies
    );
    if (!otherBankruptcy) return;
    state.seenBankruptcyEventIds.add(otherBankruptcy.id);
    result.otherPlayerBankruptEvent = otherBankruptcy;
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
    applySharePriceWarningChecks(gameStateData, company, state, result);
    applyOtherBankruptcyChecks(gameStateData, company, state, result);
}
