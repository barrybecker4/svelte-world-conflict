import { describe, expect, it } from 'vitest';
import { formatCountdownText, formatMatchClock, isPlayerSpectating } from '$lib/client/gameSession/splashSession';

describe('splashSession helpers', () => {
    it('never marks players as spectating', () => {
        expect(isPlayerSpectating(0, 'playing')).toBe(false);
        expect(isPlayerSpectating(null, 'countdown')).toBe(false);
    });

    it('formats countdown from endsAt', () => {
        const now = 1_000_000;
        expect(formatCountdownText('countdown', now + 2500, now)).toBe('3');
        expect(formatCountdownText('countdown', now - 1, now)).toBe('GO!');
        expect(formatCountdownText('playing', now + 2500, now)).toBe('');
    });

    it('formats match clock', () => {
        const now = 1_000_000;
        expect(formatMatchClock(now + 65_000, now)).toBe('1:05');
        expect(formatMatchClock(null, now)).toBe('—');
    });
});
