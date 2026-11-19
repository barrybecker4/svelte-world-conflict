import type { WarfrontState } from '#lib/game/entities/gameTypes.js';

/** Persist selected unit ids into a numbered control group. */
export function saveGroup(groups: Map<number, string[]>, group: number, unitIds: string[]): void {
    groups.set(group, unitIds);
}

/** Recall a control group, dropping ids that no longer exist as units. */
export function recallGroup(
    groups: Map<number, string[]>,
    group: number,
    state: WarfrontState
): Set<string> {
    const ids = groups.get(group) ?? [];
    return new Set(ids.filter(id => state.units[id]));
}
