import { describe, expect, it } from 'vitest';
import { getAiTypeSelectionValue, parseAiTypeSelectionValue, shouldHideStanceForSlot } from '../aiTypeSelection';
import type { PlayerSlot } from '#lib/game/types.js';

describe('aiTypeSelection', () => {
    it('uses standard difficulty value when no preset is selected', () => {
        const slot: PlayerSlot = { slotIndex: 1, type: 'AI', difficulty: 'hard', stance: 'diversified' };
        expect(getAiTypeSelectionValue(slot)).toBe('standard:hard');
        expect(shouldHideStanceForSlot(slot)).toBe(false);
    });

    it('uses preset value and hides stance when preset is selected', () => {
        const slot: PlayerSlot = {
            slotIndex: 2,
            type: 'AI',
            difficulty: 'medium',
            aiCompanyPreset: 'strategy',
            stance: 'maximalist'
        };
        expect(getAiTypeSelectionValue(slot)).toBe('preset:strategy');
        expect(shouldHideStanceForSlot(slot)).toBe(true);
    });

    it('parses standard and preset dropdown values', () => {
        expect(parseAiTypeSelectionValue('standard:easy')).toEqual({ difficulty: 'easy' });
        expect(parseAiTypeSelectionValue('preset:nvidia')).toEqual({
            difficulty: 'medium',
            aiCompanyPreset: 'nvidia'
        });
    });
});
