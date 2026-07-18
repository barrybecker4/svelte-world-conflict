import type { CompanionRecord, CompanionRoster } from './types';

/** Client-safe companion roster (no sheets). */
export function clientSafeCompanions(roster: CompanionRoster | undefined): CompanionRoster | undefined {
    if (!roster) return undefined;
    const byId: Record<string, CompanionRecord> = {};
    for (const [id, c] of Object.entries(roster.byId)) {
        byId[id] = {
            id: c.id,
            name: c.name,
            status: c.status,
            followGroupId: c.followGroupId,
            knownFacts: [...c.knownFacts],
            ...(c.visualEntityId ? { visualEntityId: c.visualEntityId } : {})
        };
    }
    return { byId };
}
