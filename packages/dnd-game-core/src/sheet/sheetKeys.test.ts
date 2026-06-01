import { describe, expect, it } from 'vitest';
import type { CharacterSheet } from '../types';
import { resolveSheetKey } from './sheetKeys';

const sheets: Record<string, CharacterSheet> = {
    '0': { id: 'sheet-0', ownerSlot: 0, name: 'A' } as CharacterSheet,
    '1': { id: 'custom-id', ownerSlot: 1, name: 'B' } as CharacterSheet
};

describe('resolveSheetKey', () => {
    it('resolves direct slot key', () => {
        expect(resolveSheetKey(sheets, '0')).toBe('0');
    });

    it('resolves legacy sheet-N id to slot key', () => {
        expect(resolveSheetKey(sheets, 'sheet-0')).toBe('0');
    });

    it('resolves by sheet.id when key differs', () => {
        expect(resolveSheetKey(sheets, 'custom-id')).toBe('1');
    });

    it('returns null when not found', () => {
        expect(resolveSheetKey(sheets, 'missing')).toBeNull();
    });
});
