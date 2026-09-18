import { describe, expect, it } from 'vitest';
import { namedSeatSyncPollMode } from './namedSeatSyncPollMode';

describe('namedSeatSyncPollMode', () => {
    it('polls waiting rooms at the waiting interval', () => {
        expect(namedSeatSyncPollMode('waiting')).toBe('waiting');
    });

    it('keeps polling through completed so rematchGameId can flip Join rematch', () => {
        expect(namedSeatSyncPollMode('playing')).toBe('playing');
        expect(namedSeatSyncPollMode('completed')).toBe('playing');
    });

    it('does not poll loading or error', () => {
        expect(namedSeatSyncPollMode('loading')).toBe('none');
        expect(namedSeatSyncPollMode('error')).toBe('none');
    });
});
