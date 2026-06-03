import { describe, expect, it } from 'vitest';
import { createStarterSheet } from '../../lifecycle/phases';
import { applySheetDelta } from './applySheetDelta';

describe('applySheetDelta', () => {
    it('applies hp and spell slot use without mutating the original sheet', () => {
        const sheet = createStarterSheet(0, 'Bar', 'Wizard', 'Human');
        sheet.spellSlots = { byLevel: { '1': { max: 2, used: 0 } } };
        sheet.hp = { current: 10, max: 10 };

        const next = applySheetDelta(sheet, {
            sheetId: '0',
            hp: { current: 7 },
            spellSlotUse: { level: 1 }
        });

        expect(sheet.hp.current).toBe(10);
        expect(sheet.spellSlots.byLevel['1']!.used).toBe(0);
        expect(next.hp.current).toBe(7);
        expect(next.spellSlots.byLevel['1']!.used).toBe(1);
    });

    it('caps spell slot use at max', () => {
        const sheet = createStarterSheet(0, 'Bar', 'Wizard', 'Human');
        sheet.spellSlots = { byLevel: { '1': { max: 1, used: 1 } } };

        const next = applySheetDelta(sheet, {
            sheetId: '0',
            spellSlotUse: { level: 1, count: 2 }
        });

        expect(next.spellSlots.byLevel['1']!.used).toBe(1);
    });

    it('merges inventory quantities for existing items', () => {
        const sheet = createStarterSheet(0, 'Bar', 'Fighter', 'Human');
        sheet.inventory = [{ id: 'potion', name: 'Potion', quantity: 1 }];

        const next = applySheetDelta(sheet, {
            sheetId: '0',
            inventoryAdd: [{ id: 'potion', name: 'Potion', quantity: 2 }]
        });

        expect(next.inventory).toEqual([{ id: 'potion', name: 'Potion', quantity: 3 }]);
    });
});
