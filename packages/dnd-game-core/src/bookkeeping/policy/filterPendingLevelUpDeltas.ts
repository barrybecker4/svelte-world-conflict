import type { BookkeepingDiff, SheetDelta } from '../schema';
import type { GameRecord } from '../../types';
import { hasIncompletePendingLevelUp } from '../../sheet/progression/pendingLevelUp';
import { resolveSheetKey } from '../../sheet/sheetKeys';

function stripPendingLevelUpFields(delta: SheetDelta): { delta: SheetDelta; stripped: number } {
    let stripped = 0;
    let next = delta;

    const stripField = <K extends keyof SheetDelta>(key: K) => {
        if (next[key] !== undefined) {
            stripped += 1;
            const copy = { ...next };
            delete copy[key];
            next = copy;
        }
    };

    stripField('level');
    stripField('abilityAdd');
    stripField('featureAdd');
    stripField('spellAdd');

    if (next.hp?.max !== undefined) {
        stripped += 1;
        next = {
            ...next,
            hp: next.hp.current !== undefined ? { current: next.hp.current } : undefined
        };
        if (next.hp && Object.keys(next.hp).length === 0) {
            const { hp: _hp, ...rest } = next;
            next = rest as SheetDelta;
        }
    }

    return { delta: next, stripped };
}

export function filterPendingLevelUpDeltas(
    diff: BookkeepingDiff,
    game: GameRecord
): { diff: BookkeepingDiff; stripped: number } {
    const pending = game.dnd.pendingLevelUps;
    if (!pending || Object.keys(pending).length === 0) return { diff, stripped: 0 };

    let totalStripped = 0;
    const deltas = diff.deltas.map((delta) => {
        const sheetKey =
            resolveSheetKey(game.dnd.sheets, delta.sheetId) ?? String(delta.sheetId);
        if (!hasIncompletePendingLevelUp(game, sheetKey)) return delta;

        const { delta: cleaned, stripped } = stripPendingLevelUpFields(delta);
        totalStripped += stripped;
        return cleaned;
    });

    return {
        diff: totalStripped > 0 ? { ...diff, deltas } : diff,
        stripped: totalStripped
    };
}
