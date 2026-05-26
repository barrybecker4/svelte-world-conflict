import { describe, expect, it } from 'vitest';
import { filterBookkeepingXp } from './filterBookkeepingXp';
import type { BookkeepingDiff } from './bookkeeping';

describe('filterBookkeepingXp', () => {
    it('strips xp and level deltas on normal beats', () => {
        const diff: BookkeepingDiff = {
            deltas: [{ sheetId: '0', xpAdd: 500, level: 4 }],
            events: []
        };
        const filtered = filterBookkeepingXp(diff, { oocOnlyBeat: false });
        expect(filtered.deltas[0]?.xpAdd).toBeUndefined();
        expect(filtered.deltas[0]?.level).toBeUndefined();
    });

    it('preserves xp and level deltas on OOC beats', () => {
        const diff: BookkeepingDiff = {
            deltas: [{ sheetId: '0', xpAdd: 300, level: 2 }],
            events: []
        };
        const filtered = filterBookkeepingXp(diff, { oocOnlyBeat: true });
        expect(filtered.deltas[0]?.xpAdd).toBe(300);
        expect(filtered.deltas[0]?.level).toBe(2);
    });
});
