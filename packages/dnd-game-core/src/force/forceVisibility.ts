import { forceCountIsKnown, publicForceSize } from './forceSizeBand';
import type { ForceRecord, ForceRoster } from './types';

/** Strip exact counts unless revealed; attach publicSize for UI. */
export function clientSafeForces(roster: ForceRoster | undefined): ForceRoster | undefined {
    if (!roster) return undefined;
    const byId: Record<string, ForceRecord> = {};
    for (const [id, f] of Object.entries(roster.byId)) {
        const known = forceCountIsKnown(f);
        byId[id] = {
            id: f.id,
            label: f.label,
            status: f.status,
            // Placeholder 0 when hidden so clients cannot read true strength from count.
            count: known ? f.count : 0,
            followGroupId: f.followGroupId,
            knownFacts: [...f.knownFacts],
            publicSize: publicForceSize(f),
            ...(f.quality ? { quality: f.quality } : {}),
            ...(f.morale ? { morale: f.morale } : {}),
            ...(f.visualEntityId ? { visualEntityId: f.visualEntityId } : {})
        };
    }
    return { byId };
}
