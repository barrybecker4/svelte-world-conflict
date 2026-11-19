import type { AcquisitionImpactReport, GameEvent } from '#lib/game/types.js';
import { isEventFromThisGame } from '#lib/client/eventLog/index.js';
import { getEventTimestamp, sortEventLogByTime } from '#lib/client/eventLogTime.js';

export function isAcquisitionImpactReport(v: unknown): v is AcquisitionImpactReport {
    if (!v || typeof v !== 'object') return false;
    const o = v as Record<string, unknown>;
    if (typeof o.targetCompanyId !== 'string') return false;
    if (typeof o.targetCompanyName !== 'string') return false;
    if (!Array.isArray(o.rows)) return false;
    if (!Array.isArray(o.stakeRows)) return false;
    if (typeof o.milestonesGained !== 'number') return false;
    if (typeof o.patentsGained !== 'number') return false;
    return true;
}

/**
 * First unseen player_deal (acquisition) where this company is the acquirer and impact payload exists.
 * Respects game start and seen ids (same spirit as deal toasts).
 */
export function findNextUnseenAcquisitionImpactForAcquirer(
    eventLog: GameEvent[],
    gameStartDate: Date | null,
    seenAcquisitionImpactEventIds: Set<string>,
    acquirerCompanyId: string | null
): { eventId: string; impact: AcquisitionImpactReport } | null {
    if (!acquirerCompanyId) return null;
    const sorted = sortEventLogByTime(
        eventLog.filter(e => {
            if (e.type !== 'player_deal') return false;
            if (seenAcquisitionImpactEventIds.has(e.id)) return false;
            if (!isEventFromThisGame(getEventTimestamp(e), gameStartDate)) return false;
            const d = e.data as Record<string, unknown> | undefined;
            if (!d || d.dealType !== 'acquisition') return false;
            if (d.fromCompanyId !== acquirerCompanyId) return false;
            if (!isAcquisitionImpactReport(d.acquisitionImpact)) return false;
            return true;
        })
    );
    const first = sorted[0];
    if (!first) return null;
    const d = first.data as { acquisitionImpact: AcquisitionImpactReport };
    return { eventId: first.id, impact: d.acquisitionImpact };
}
