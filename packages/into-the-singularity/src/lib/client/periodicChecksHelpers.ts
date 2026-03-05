import { logger } from 'multiplayer-framework/shared';
import type { Company, ActiveEvent, PendingPolicyQuestion, GameEvent } from '$lib/game/types';
import { BITCOIN_EVENTS } from '$lib/game/events/definitions/bitcoinEvents';
import type { MacroState } from '$lib/game/types';
import { SHARE_PRICE_WARNING_BASELINE_RATIO } from '$lib/game/constants/bitcoinConstants';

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
/** Events handled via event log (with placeholder replacement); exclude from generic activeEvents slice. */
const WORLD_EVENT_DIALOG_IDS_SET = new Set<string>(WORLD_EVENT_DIALOG_IDS);

/** Singularity events are logged as world_event; show dialog from event log when activeEvents slice was missed (e.g. game ended). */
const SINGULARITY_EVENT_IDS = ['singularity_near', 'singularity'] as const;
const SINGULARITY_EVENT_IDS_SET = new Set<string>(SINGULARITY_EVENT_IDS);

export function computeBlackSwanEvents(
    lastEventCount: number,
    currentEventCount: number,
    activeEvents: ActiveEvent[]
): BlackSwanResult {
    if (lastEventCount < 0 || currentEventCount <= lastEventCount) {
        return { blackSwanEvents: [], lastEventCount: Math.max(lastEventCount, currentEventCount) };
    }
    const slice = activeEvents
        .slice(lastEventCount)
        .filter((e) => !WORLD_EVENT_DIALOG_IDS_SET.has(e.id));
    return { blackSwanEvents: slice, lastEventCount: currentEventCount };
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
    const unseen = eventLog.find(
        (event: GameEvent) =>
            event.type === 'share_price_warning' &&
            event.companyId === companyId &&
            !seenIds.has(event.id)
    );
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
    return votes.has(playerId);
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

function findUnseenWorldEventByEventId(
    eventLog: GameEvent[],
    seenWorldEventDialogIds: Set<string>,
    eventId: string
): GameEvent | null {
    return (
        eventLog.find(
            (e: GameEvent) =>
                e.type === 'world_event' &&
                (e.data as { eventId?: string } | undefined)?.eventId === eventId &&
                !seenWorldEventDialogIds.has(e.id)
        ) ?? null
    );
}

const TRANSITION_DATE_PLACEHOLDER = '{TRANSITION_DATE}';

function formatTransitionDate(triggerDate: Date): string {
    return triggerDate.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    });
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
    const currentEventCount = activeEvents.length;
    const blackSwanResult = computeBlackSwanEvents(state.lastEventCount, currentEventCount, activeEvents);
    result.blackSwanEvents = [...blackSwanResult.blackSwanEvents];
    result.lastEventCount = blackSwanResult.lastEventCount;
    for (const e of blackSwanResult.blackSwanEvents) {
        state.seenBlackSwanDialogEventIds.add(e.id);
    }

    const eventLog = gameStateData.eventLog ?? [];
    const gameStartDate = gameStateData.config?.startDate
        ? typeof gameStateData.config.startDate === 'string'
            ? new Date(gameStateData.config.startDate)
            : gameStateData.config.startDate
        : null;

    if (eventLog.length > 0 && state.seenWorldEventDialogIds) {
        for (const eventId of WORLD_EVENT_DIALOG_IDS) {
            if (eventId === 'bitcoin_standard' && macro.monetaryStandard !== 'bitcoin') continue;
            const logEntry = findUnseenWorldEventByEventId(
                eventLog,
                state.seenWorldEventDialogIds,
                eventId
            );
            if (logEntry) {
                const ts = logEntry.timestamp instanceof Date ? logEntry.timestamp : new Date(logEntry.timestamp as string);
                const isFromThisGame =
                    !gameStartDate || (!isNaN(gameStartDate.getTime()) && ts >= gameStartDate);
                if (isFromThisGame) {
                    const catalogEvent = BITCOIN_EVENTS.find(e => e.id === eventId);
                    if (catalogEvent) {
                        let description: string;
                        if (eventId === 'bitcoin_standard_approaching') {
                            const logDesc = typeof logEntry.description === 'string' ? logEntry.description : '';
                            if (logDesc && !logDesc.includes(TRANSITION_DATE_PLACEHOLDER)) {
                                description = logDesc;
                            } else {
                                description = catalogEvent.description;
                                if (description.includes(TRANSITION_DATE_PLACEHOLDER)) {
                                    const btcCascade = macro.pendingCascades?.find(
                                        (c) => c.eventId === 'bitcoin_standard'
                                    );
                                    const triggerDate =
                                        btcCascade?.triggerDate != null
                                            ? btcCascade.triggerDate instanceof Date
                                                ? btcCascade.triggerDate
                                                : new Date(btcCascade.triggerDate as string)
                                            : null;
                                    const formatted =
                                        triggerDate != null && !isNaN(triggerDate.getTime())
                                            ? formatTransitionDate(triggerDate)
                                            : null;
                                    description = formatted
                                        ? description.replace(TRANSITION_DATE_PLACEHOLDER, formatted)
                                        : description.replace(` on ${TRANSITION_DATE_PLACEHOLDER}`, '.');
                                }
                            }
                        } else {
                            description = catalogEvent.description;
                        }
                        result.blackSwanEvents.push({
                            id: catalogEvent.id,
                            name: catalogEvent.name,
                            description,
                            startDate: ts,
                            endDate: null,
                            severity: catalogEvent.severity,
                            appliedEffects: [],
                            isGood: catalogEvent.isGood ?? false
                        });
                        state.seenWorldEventDialogIds.add(logEntry.id);
                    }
                }
            }
        }
    }

    // Fallback: show dialog for black_swan log entries we have not yet shown (handles out-of-order
    // broadcasts or merged eventLog where activeEvents slice missed the event).
    if (eventLog.length > 0 && state.seenBlackSwanDialogEventIds) {
        const blackSwanLogEntries = eventLog
            .filter(
                (e: GameEvent) =>
                    e.type === 'black_swan' &&
                    (e.data as { eventId?: string } | undefined)?.eventId != null
            )
            .sort((a, b) => {
                const ta = a.timestamp instanceof Date ? a.timestamp.getTime() : new Date(a.timestamp as string).getTime();
                const tb = b.timestamp instanceof Date ? b.timestamp.getTime() : new Date(b.timestamp as string).getTime();
                return ta - tb;
            });
        const activeEventIds = new Set(activeEvents.map((e) => e.id));
        for (const logEntry of blackSwanLogEntries) {
            const eventId = (logEntry.data as { eventId: string }).eventId;
            if (
                WORLD_EVENT_DIALOG_IDS_SET.has(eventId) ||
                state.seenBlackSwanDialogEventIds.has(eventId) ||
                activeEventIds.has(eventId)
            ) {
                continue;
            }
            const ts = logEntry.timestamp instanceof Date ? logEntry.timestamp : new Date(logEntry.timestamp as string);
            const isFromThisGame =
                !gameStartDate || (!isNaN(gameStartDate.getTime()) && ts >= gameStartDate);
            if (!isFromThisGame) continue;
            state.seenBlackSwanDialogEventIds.add(eventId);
            result.blackSwanEvents.push({
                id: eventId,
                name: typeof logEntry.title === 'string' ? logEntry.title : 'Event',
                description: typeof logEntry.description === 'string' ? logEntry.description : '',
                startDate: ts,
                endDate: null,
                severity: typeof logEntry.severity === 'number' ? logEntry.severity : 2,
                appliedEffects: [],
                isGood: logEntry.isGood === true
            });
        }
    }

    // Fallback: singularity_near and singularity are logged as world_event; show dialog from event log
    // when activeEvents slice was missed (e.g. game ended same tick and client got completed before slice).
    if (eventLog.length > 0 && state.seenBlackSwanDialogEventIds) {
        const singularityLogEntries = eventLog
            .filter(
                (e: GameEvent) =>
                    e.type === 'world_event' &&
                    SINGULARITY_EVENT_IDS_SET.has((e.data as { eventId?: string } | undefined)?.eventId ?? '')
            )
            .sort((a, b) => {
                const ta = a.timestamp instanceof Date ? a.timestamp.getTime() : new Date(a.timestamp as string).getTime();
                const tb = b.timestamp instanceof Date ? b.timestamp.getTime() : new Date(b.timestamp as string).getTime();
                return ta - tb;
            });
        for (const logEntry of singularityLogEntries) {
            const eventId = (logEntry.data as { eventId: string }).eventId;
            if (state.seenBlackSwanDialogEventIds.has(eventId)) continue;
            const ts = logEntry.timestamp instanceof Date ? logEntry.timestamp : new Date(logEntry.timestamp as string);
            const isFromThisGame =
                !gameStartDate || (!isNaN(gameStartDate.getTime()) && ts >= gameStartDate);
            if (!isFromThisGame) continue;
            state.seenBlackSwanDialogEventIds.add(eventId);
            result.blackSwanEvents.push({
                id: eventId,
                name: typeof logEntry.title === 'string' ? logEntry.title : 'Event',
                description: typeof logEntry.description === 'string' ? logEntry.description : '',
                startDate: ts,
                endDate: null,
                severity: typeof logEntry.severity === 'number' ? logEntry.severity : 2,
                appliedEffects: [],
                isGood: logEntry.isGood === true
            });
        }
    }

    const currentStatus = company.status;
    result.bankruptCompany = computeBankruptCompany(state.previousCompanyStatus, currentStatus, company);
    result.previousCompanyStatus = currentStatus;
}

export function applyEventLogChecks(
    gameStateData: {
        eventLog?: GameEvent[];
        companies?: Map<string, Company>;
        macro?: { monetaryStandard?: string };
    },
    company: Company,
    state: PeriodicChecksStateRef,
    result: PeriodicChecksResultMutable
): void {
    const eventLog = gameStateData.eventLog ?? [];
    const sharePriceWarning = findUnseenSharePriceWarning(eventLog, company.id, state.seenSharePriceWarningIds);
    if (sharePriceWarning) {
        const isBitcoinStandard = gameStateData.macro?.monetaryStandard === 'bitcoin';
        const baselineSharePrice =
            (company.valuationAtStartOfYear ?? 0) > 0 && (company.sharesOutstanding ?? 0) > 0
                ? (company.valuationAtStartOfYear ?? 0) / (company.sharesOutstanding ?? 1)
                : Infinity;
        const stillInDanger = isBitcoinStandard
            ? baselineSharePrice > 0 &&
              company.sharePrice < baselineSharePrice * SHARE_PRICE_WARNING_BASELINE_RATIO
            : company.sharePrice < SHARE_PRICE_WARNING_THRESHOLD;
        if (stillInDanger) {
            for (const ev of eventLog) {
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
