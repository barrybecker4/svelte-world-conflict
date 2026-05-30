import type { BookkeepingDiff, SheetDelta } from './bookkeeping';

export interface FilterBookkeepingXpOptions {
    oocOnlyBeat?: boolean;
}

export function filterBookkeepingXp(
    diff: BookkeepingDiff,
    options: FilterBookkeepingXpOptions = {}
): BookkeepingDiff {
    if (options.oocOnlyBeat) return diff;

    let stripped = 0;
    const deltas: SheetDelta[] = diff.deltas.map((delta) => {
        if (
            delta.xpAdd === undefined &&
            delta.xp === undefined &&
            delta.level === undefined
        ) {
            return delta;
        }
        stripped += 1;
        const { xpAdd: _x, xp: _xp, level: _l, ...rest } = delta;
        return rest as SheetDelta;
    });

    return stripped > 0 ? { ...diff, deltas } : diff;
}
