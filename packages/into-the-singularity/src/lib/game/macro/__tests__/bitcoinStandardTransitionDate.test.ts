import { describe, expect, it } from 'vitest';
import { parseMacroTransitionDate } from '../bitcoinStandardTransitionDate';
import type { MacroState } from '#lib/game/types.js';

describe('parseMacroTransitionDate', () => {
    it('returns null when macro is null or date missing', () => {
        expect(parseMacroTransitionDate(null)).toBeNull();
        expect(parseMacroTransitionDate(undefined)).toBeNull();
        expect(parseMacroTransitionDate({} as MacroState)).toBeNull();
    });

    it('returns the same Date instance when already a Date', () => {
        const d = new Date('2035-06-01T12:00:00Z');
        const macro = { bitcoinStandardTransitionDate: d } as MacroState;
        expect(parseMacroTransitionDate(macro)).toBe(d);
    });

    it('parses ISO string from serialized state', () => {
        const macro = {
            bitcoinStandardTransitionDate: '2035-06-01T12:00:00.000Z'
        } as unknown as MacroState;
        const parsed = parseMacroTransitionDate(macro);
        expect(parsed).not.toBeNull();
        expect(parsed!.toISOString()).toBe('2035-06-01T12:00:00.000Z');
    });
});
