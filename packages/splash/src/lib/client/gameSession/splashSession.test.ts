import { describe, expect, it } from 'vitest';
import { formatCountdownText, formatMatchClock, isPlayerSpectating, computeStateUpdateEffects } from '#lib/client/gameSession/splashSession.js';
import type { SplashState } from '#lib/game/entities/gameTypes.js';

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
        expect(formatMatchClock(now, now)).toBe('0:00');
        expect(formatMatchClock(null, now)).toBe('—');
    });

    it('detects the transition into finished', () => {
        const playing = { phase: 'playing' } as SplashState;
        const finished = { phase: 'finished' } as SplashState;
        expect(computeStateUpdateEffects(playing, finished).justFinished).toBe(true);
        expect(computeStateUpdateEffects(finished, finished).justFinished).toBe(false);
    });
});
