import { describe, expect, it } from 'vitest';
import { techNodeState } from '#lib/game/ui/research/techNodeState.js';

describe('techNodeState', () => {
    it('returns done when unlocked', () => {
        expect(techNodeState(['landHealth1'], new Set(), 'landHealth1')).toBe('done');
    });

    it('returns researching when active and not unlocked', () => {
        expect(techNodeState([], new Set(['landHealth1']), 'landHealth1')).toBe('researching');
    });

    it('returns available when prerequisites are met', () => {
        expect(techNodeState([], new Set(), 'landHealth1')).toBe('available');
    });

    it('returns locked when prerequisites are missing', () => {
        expect(techNodeState([], new Set(), 'landHealth2')).toBe('locked');
        expect(techNodeState(['landHealth1'], new Set(), 'landHealth2')).toBe('available');
    });

    it('prefers done over researching', () => {
        expect(techNodeState(['landHealth1'], new Set(['landHealth1']), 'landHealth1')).toBe('done');
    });
});
