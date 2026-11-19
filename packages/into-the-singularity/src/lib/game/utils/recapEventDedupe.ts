import type { GameEvent } from '#lib/game/types.js';

function recapFingerprint(e: GameEvent): string {
    const d = e.data as Record<string, unknown> | undefined;
    switch (e.type) {
        case 'game_end':
            return 'game_end';
        case 'world_event':
        case 'black_swan': {
            const eventId = typeof d?.eventId === 'string' ? d.eventId : null;
            return eventId ? `${e.type}:${eventId}` : `${e.type}:${e.title}`;
        }
        case 'tech_unlock': {
            const milestone = typeof d?.milestone === 'string' ? d.milestone : null;
            return milestone ? `tech_unlock:${milestone}` : `tech_unlock:${e.title}`;
        }
        case 'company_bankrupt':
            return `company_bankrupt:${e.companyId ?? 'unknown'}`;
        default:
            return e.id;
    }
}

/** Newest-first list: drops duplicate logical entries (same game_end, same world event id, same tech milestone, same bankrupt company). */
export function dedupeRecapEvents(newestFirst: GameEvent[], maxCount: number): GameEvent[] {
    const seen = new Set<string>();
    const out: GameEvent[] = [];
    for (const e of newestFirst) {
        const fp = recapFingerprint(e);
        if (seen.has(fp)) continue;
        seen.add(fp);
        out.push(e);
        if (out.length >= maxCount) break;
    }
    return out;
}
