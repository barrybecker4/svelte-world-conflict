import { describe, expect, it } from 'vitest';
import {
    filterLiveScorchStamps,
    pruneSeenExplosions,
    scorchFadeAlpha,
    scorchStampScale
} from '#lib/renderer/core/scorchDecals.js';
import type { ExplosionEvent } from '#lib/game/entities/gameTypes.js';

function explosion(id: string): ExplosionEvent {
    return {
        id,
        x: 0,
        y: 0,
        size: 'small',
        ticksRemaining: 5
    };
}

describe('pruneSeenExplosions', () => {
    it('drops ids that are no longer live without wiping active ones', () => {
        const seen = new Set(['a', 'b', 'c']);
        pruneSeenExplosions(seen, [explosion('b')]);
        expect([...seen]).toEqual(['b']);
    });

    it('keeps live ids so a later sync does not re-stamp them', () => {
        const seen = new Set(['live-1', 'live-2']);
        const live = [explosion('live-1'), explosion('live-2')];
        pruneSeenExplosions(seen, live);
        expect(seen.has('live-1')).toBe(true);
        expect(seen.has('live-2')).toBe(true);
        for (const e of live) {
            expect(seen.has(e.id)).toBe(true);
        }
    });
});

describe('scorchStampScale / fade', () => {
    it('scales by size and decal resolution', () => {
        expect(scorchStampScale('small', 0.25)).toBeCloseTo(1.05 * 0.25);
        expect(scorchStampScale('large', 0.25)).toBeGreaterThan(scorchStampScale('medium', 0.25));
    });

    it('fades alpha over time and filters expired stamps', () => {
        expect(scorchFadeAlpha(0, 500, 1000)).toBeCloseTo(0.5);
        const stamps = [
            { x: 0, y: 0, scale: 1, rotation: 0, stampedAt: 0 },
            { x: 1, y: 1, scale: 1, rotation: 0, stampedAt: 900 }
        ];
        expect(filterLiveScorchStamps(stamps, 1000, 1000)).toHaveLength(1);
        expect(filterLiveScorchStamps(stamps, 1000, 1000)[0]!.stampedAt).toBe(900);
    });
});
