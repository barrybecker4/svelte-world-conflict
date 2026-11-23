import { describe, expect, it } from 'vitest';
import {
    effectiveResearchingIds,
    settlePendingResearch,
    techNodeState
} from '#lib/game/ui/research/techNodeState.js';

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

describe('optimistic research toggles', () => {
    const none = { start: new Set<string>(), stop: new Set<string>() };

    it('shows a just-started project as researching before the server echoes it', () => {
        const ids = effectiveResearchingIds([], [], { ...none, start: new Set(['landVision']) });
        expect(ids.has('landVision')).toBe(true);
    });

    it('hides a just-stopped project and ignores starts for finished research', () => {
        const ids = effectiveResearchingIds(['landVision'], ['landHealth1'], {
            start: new Set(['landHealth1']),
            stop: new Set(['landVision'])
        });
        expect([...ids]).toEqual([]);
    });

    it('settles toggles once the server reflects them', () => {
        const pending = { start: new Set(['landVision', 'landHealth1']), stop: new Set(['landDamage1']) };
        const settled = settlePendingResearch(['landVision'], [], pending);
        expect([...settled.start]).toEqual(['landHealth1']);
        expect([...settled.stop]).toEqual([]);
    });
});
