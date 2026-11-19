import { describe, expect, it, vi } from 'vitest';
import type { MatchwiseClaimEvent } from '#lib/game/types.js';
import { createIdleAnimationState } from './claimAnimation';
import { createClaimPlayback, resolveRegisteredFlyTargetRect } from './claimPlayback';
import { claimsToAnimate } from './claimsToAnimate';

function claim(seq: number): MatchwiseClaimEvent {
    return {
        seq,
        slotIndex: 0,
        cardIds: ['a', 'b', 'c'],
        valid: true,
        at: seq,
        slotsBefore: ['a', 'b', 'c']
    };
}

function silentUi() {
    return {
        setAnimationState: vi.fn(),
        setAnimating: vi.fn(),
        setFlyLayer: vi.fn(),
        resolveFlyTargetRect: () => null,
        collectFlyCards: () => [],
        onRevealScores: vi.fn(),
        onMatchFoundSound: vi.fn(),
        onInvalidMatchSound: vi.fn()
    };
}

describe('resolveRegisteredFlyTargetRect', () => {
    it('returns null when the scoreboard target is missing (no DOM fallback)', () => {
        expect(resolveRegisteredFlyTargetRect({}, 0)).toBeNull();
    });
});

describe('createClaimPlayback queue drain', () => {
    it('while busy with N, then N+1 and N+2 arrive, flush plays N+1 then N+2', () => {
        const playback = createClaimPlayback(silentUi());
        playback.beginBusy(1);

        const recent = [claim(1), claim(2), claim(3)];
        expect(playback.peekNext(recent)).toBeNull();

        playback.endBusy();
        expect(claimsToAnimate(recent, playback.getLastSeenClaimSeq()).map(c => c.seq)).toEqual([
            2, 3
        ]);
        expect(playback.peekNext(recent)?.seq).toBe(2);

        playback.beginBusy(2);
        playback.endBusy();
        expect(playback.peekNext(recent)?.seq).toBe(3);
    });

    it('resetTracking jumps to the latest claim seq without animating history', () => {
        const playback = createClaimPlayback(silentUi());
        playback.resetTracking(5);
        expect(playback.getLastSeenClaimSeq()).toBe(5);
        expect(playback.peekNext([claim(5), claim(6)])?.seq).toBe(6);
        expect(createIdleAnimationState().phase).toBe('idle');
    });
});
