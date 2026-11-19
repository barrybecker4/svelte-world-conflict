import type { GameEvent } from '#lib/game/types.js';
import { dedupeEventLogById, dedupeEventLogByIdAndTechUnlockMilestone } from '#lib/game/utils/eventLogUtils.js';

/**
 * Merge a prior client event log with an incoming snapshot (e.g. trimmed WebSocket tail).
 * Retains entries whose ids are absent from the incoming tail (rolling windows drop older rows),
 * then appends the incoming tail so newer rows and updates win for overlapping ids.
 */
export function mergeEventLogsForUpdate(current: GameEvent[], incoming: GameEvent[]): GameEvent[] {
    const incomingDeduped = dedupeEventLogById(incoming);
    if (incomingDeduped.length === 0) {
        return dedupeEventLogByIdAndTechUnlockMilestone(current);
    }
    const incomingIds = new Set(incomingDeduped.map(e => e.id));
    const retained = current.filter(e => !incomingIds.has(e.id));
    return dedupeEventLogByIdAndTechUnlockMilestone([...retained, ...incomingDeduped]);
}
