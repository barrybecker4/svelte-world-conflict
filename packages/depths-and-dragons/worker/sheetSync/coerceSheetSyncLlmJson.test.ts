import { describe, it, expect } from 'vitest';
import { parseSheetSyncDiff } from '@dnd/game-core/bookkeeping/sync/sheetSync';
import { coerceSheetSyncLlmJson } from './coerceSheetSyncLlmJson';

describe('coerceSheetSyncLlmJson', () => {
    it('wraps bare hp object for a sole witness', () => {
        expect(coerceSheetSyncLlmJson({ current: 4, max: 12 }, ['0'])).toEqual({
            deltas: [{ sheetId: '0', hp: { current: 4, max: 12 } }]
        });
    });

    it('does not wrap bare hp when multiple witnesses', () => {
        expect(coerceSheetSyncLlmJson({ current: 4, max: 12 }, ['0', '1'])).toEqual({
            current: 4,
            max: 12
        });
    });

    it('moves hp fields from delta entry to hp sub-object', () => {
        expect(
            coerceSheetSyncLlmJson({ deltas: [{ sheetId: '0', current: 4, max: 12 }] }, ['0'])
        ).toEqual({
            deltas: [{ sheetId: '0', hp: { current: 4, max: 12 } }]
        });
    });

    it('adds sheetId to delta missing it when sole witness', () => {
        expect(coerceSheetSyncLlmJson({ deltas: [{ current: 6 }] }, ['1'])).toEqual({
            deltas: [{ sheetId: '1', hp: { current: 6 } }]
        });
    });

    it('wraps top-level hp key for sole witness', () => {
        expect(coerceSheetSyncLlmJson({ hp: { current: 3 } }, ['0'])).toEqual({
            deltas: [{ sheetId: '0', hp: { current: 3 } }]
        });
    });

    it('parses goblin-fight style bare hp through Zod', () => {
        const coerced = coerceSheetSyncLlmJson({ current: 4, max: 12 }, ['0']);
        const parsed = parseSheetSyncDiff(coerced);
        expect(parsed?.deltas[0]).toEqual({ sheetId: '0', hp: { current: 4, max: 12 } });
    });

    it('wraps bare inventory item for a sole witness as inventoryRemove', () => {
        expect(coerceSheetSyncLlmJson({ id: 'javelin', name: 'Javelin' }, ['0'])).toEqual({
            deltas: [{ sheetId: '0', inventoryRemove: ['javelin'] }]
        });
    });

    it('wraps bare inventory item with quantity as inventoryAdd', () => {
        expect(
            coerceSheetSyncLlmJson({ id: 'potion', name: 'Healing potion', quantity: 2 }, ['0'])
        ).toEqual({
            deltas: [{ sheetId: '0', inventoryAdd: [{ id: 'potion', name: 'Healing potion', quantity: 2 }] }]
        });
    });

    it('does not wrap bare inventory item when multiple witnesses', () => {
        expect(coerceSheetSyncLlmJson({ id: 'javelin', name: 'Javelin' }, ['0', '1'])).toEqual({
            id: 'javelin',
            name: 'Javelin'
        });
    });

    it('wraps bare inventory item inside deltas array', () => {
        expect(
            coerceSheetSyncLlmJson({ deltas: [{ id: 'javelins', name: 'Javelin' }] }, ['0'])
        ).toEqual({
            deltas: [{ sheetId: '0', inventoryRemove: ['javelins'] }]
        });
    });

    it('parses goblin-fight style bare javelin through Zod', () => {
        const coerced = coerceSheetSyncLlmJson({ id: 'javelin', name: 'Javelin' }, ['0']);
        const parsed = parseSheetSyncDiff(coerced);
        expect(parsed?.deltas[0]).toEqual({ sheetId: '0', inventoryRemove: ['javelin'] });
    });
});
