import { describe, expect, it } from 'vitest';
import { connectionHint, dmPhaseLabel } from './dmPhase';

describe('dmPhaseLabel', () => {
    it('returns null for idle', () => {
        expect(dmPhaseLabel('idle')).toBeNull();
    });

    it('returns user-facing labels for active phases', () => {
        expect(dmPhaseLabel('queued')).toBe('Queued for DM…');
        expect(dmPhaseLabel('preparing')).toBe('Calling DM…');
        expect(dmPhaseLabel('writing')).toBe('DM is writing…');
        expect(dmPhaseLabel('committing')).toBeNull();
    });

    it('includes error message when error phase has detail', () => {
        expect(dmPhaseLabel('error', 'timed out')).toBe('DM error: timed out');
    });

    it('shows generic failure label when error has no detail', () => {
        expect(dmPhaseLabel('error', null)).toBe('DM turn failed');
        expect(dmPhaseLabel('error')).toBe('DM turn failed');
    });
});

describe('connectionHint', () => {
    it('reports DM session when fully connected', () => {
        expect(connectionHint(true, true)).toBe('DM session');
    });

    it('reports degraded state when connected but DM session is down', () => {
        expect(connectionHint(true, false)).toBe('Game sync only (no DM session)');
    });

    it('reports Disconnected when offline, regardless of session flag', () => {
        expect(connectionHint(false, false)).toBe('Disconnected');
        expect(connectionHint(false, true)).toBe('Disconnected');
    });
});
