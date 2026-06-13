import { describe, expect, it } from 'vitest';
import { applySheetSyncToBookkeepingDiff, parseSheetSyncDiff } from './sheetSync';

describe('parseSheetSyncDiff', () => {
    it('parses gold and inventory deltas', () => {
        const parsed = parseSheetSyncDiff({
            deltas: [
                { sheetId: '0', goldAdd: 40, silverAdd: 10 },
                { sheetId: '0', inventoryAdd: [{ id: 'journal', name: 'Journal' }] }
            ]
        });
        expect(parsed?.deltas).toHaveLength(2);
        expect(parsed?.deltas[0]?.goldAdd).toBe(40);
    });

    it('returns null for invalid payload', () => {
        expect(parseSheetSyncDiff('not json')).toBeNull();
    });

    it('treats null xp fields as omitted', () => {
        const parsed = parseSheetSyncDiff({
            deltas: [{ sheetId: '0', level: null, xp: null, xpAdd: null, goldAdd: 10 }]
        });
        expect(parsed?.deltas[0]).toEqual({ sheetId: '0', goldAdd: 10 });
    });
});

describe('applySheetSyncToBookkeepingDiff', () => {
    it('replaces bookkeeping deltas with sheet sync deltas', () => {
        const merged = applySheetSyncToBookkeepingDiff(
            {
                deltas: [{ sheetId: '0', gold: 99 }],
                events: [{ kind: 'loot', text: 'Found coin', actors: [] }]
            },
            { deltas: [{ sheetId: '0', goldAdd: 40 }] }
        );
        expect(merged.deltas).toEqual([{ sheetId: '0', goldAdd: 40 }]);
        expect(merged.events).toHaveLength(1);
    });
});
