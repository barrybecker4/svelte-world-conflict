import { describe, expect, it } from 'vitest';
import { COUNTDOWN_STALL_MS, shouldFlagCountdownStall } from './countdownStall';

describe('shouldFlagCountdownStall', () => {
    it('ignores non-countdown phases and offline clients', () => {
        expect(
            shouldFlagCountdownStall({
                phase: 'playing',
                connected: true,
                ticksUnchangedForMs: COUNTDOWN_STALL_MS * 2
            })
        ).toBe(false);
        expect(
            shouldFlagCountdownStall({
                phase: 'countdown',
                connected: false,
                ticksUnchangedForMs: COUNTDOWN_STALL_MS * 2
            })
        ).toBe(false);
    });

    it('flags a connected countdown that has not advanced', () => {
        expect(
            shouldFlagCountdownStall({
                phase: 'countdown',
                connected: true,
                ticksUnchangedForMs: COUNTDOWN_STALL_MS - 1
            })
        ).toBe(false);
        expect(
            shouldFlagCountdownStall({
                phase: 'countdown',
                connected: true,
                ticksUnchangedForMs: COUNTDOWN_STALL_MS
            })
        ).toBe(true);
    });
});
