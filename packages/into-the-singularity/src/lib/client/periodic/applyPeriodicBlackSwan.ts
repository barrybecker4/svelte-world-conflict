import type { Company, ActiveEvent, GameEvent } from '#lib/game/types.js';
import {
    appendWorldEventDialogsFromLog,
    appendBlackSwanFallbackFromLog,
    appendSingularityFallbackFromLog
} from '../eventLog';
import type { PeriodicChecksResultMutable, PeriodicChecksStateRef } from './periodicChecksTypes';
import { computeBankruptCompany, computeBlackSwanEvents } from './periodicChecksPure';

function getGameStartDate(config: { startDate?: Date | string } | undefined): Date | null {
    const startDate = config?.startDate;
    if (!startDate) return null;
    return typeof startDate === 'string' ? new Date(startDate) : startDate;
}

function markBlackSwanDialogsSeen(events: ActiveEvent[], seenSet: Set<string>): void {
    for (const event of events) {
        seenSet.add(event.id);
    }
}

/**
 * Log-derived dialogs use two id spaces: `seenWorldEventDialogIds` stores log entry ids for catalog
 * world events; `seenBlackSwanDialogEventIds` stores semantic event ids from fallbacks. Do not merge
 * these sets without reconciling that distinction or dialogs can duplicate or disappear.
 */
function runEventLogAppenderPipeline(
    eventLog: GameEvent[],
    gameStartDate: Date | null,
    macro: {
        activeEvents: ActiveEvent[];
        monetaryStandard?: string;
        pendingCascades?: { eventId: string; triggerDate: Date }[];
    },
    activeEvents: ActiveEvent[],
    state: PeriodicChecksStateRef,
    result: PeriodicChecksResultMutable
): void {
    appendWorldEventDialogsFromLog(eventLog, gameStartDate, macro, state, result);
    appendBlackSwanFallbackFromLog(eventLog, gameStartDate, activeEvents, state, result);
    appendSingularityFallbackFromLog(eventLog, gameStartDate, state, result);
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

    markBlackSwanDialogsSeen(blackSwanResult.blackSwanEvents, state.seenBlackSwanDialogEventIds);

    const eventLog = gameStateData.eventLog ?? [];
    const gameStartDate = getGameStartDate(gameStateData.config);
    runEventLogAppenderPipeline(eventLog, gameStartDate, macro, activeEvents, state, result);

    const currentStatus = company.status;
    result.bankruptCompany = computeBankruptCompany(state.previousCompanyStatus, currentStatus, company);
    result.previousCompanyStatus = currentStatus;
}
