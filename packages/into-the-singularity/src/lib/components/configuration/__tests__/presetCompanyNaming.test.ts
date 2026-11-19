import { describe, expect, it } from 'vitest';
import { getUniquePresetCompanyName } from '../aiTypeSelection';
import type { PlayerSlot } from '#lib/game/types.js';

describe('getUniquePresetCompanyName', () => {
    it('returns base preset name when unused', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'My Company' },
            { slotIndex: 1, type: 'AI', name: 'Atlas Dynamics' }
        ];
        expect(getUniquePresetCompanyName('google', slots)).toBe('Google');
    });

    it('adds numeric suffix for duplicate preset names', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'My Company' },
            { slotIndex: 1, type: 'AI', name: 'Google' },
            { slotIndex: 2, type: 'AI', name: 'Google2' }
        ];
        expect(getUniquePresetCompanyName('google', slots)).toBe('Google3');
    });

    it('ignores current slot when resolving uniqueness', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 1, type: 'AI', name: 'Amazon' },
            { slotIndex: 2, type: 'AI', name: 'Amazon2' }
        ];
        expect(getUniquePresetCompanyName('amazon', slots, 2)).toBe('Amazon2');
    });
});
