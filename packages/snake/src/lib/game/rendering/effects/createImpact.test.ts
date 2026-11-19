import { describe, expect, it } from 'vitest';
import { createImpact } from '#lib/game/rendering/effects/createImpact.js';
import {
    IMPACT_DURATION_MS,
    SPARK_COUNT,
    impactStillAlive
} from '#lib/game/rendering/effects/impactTypes.js';

describe('createImpact', () => {
    it('seeds a fixed particle count and floors thickness', () => {
        const effect = createImpact(12, 34, '#f00', 2, 1000);
        expect(effect.particles).toHaveLength(SPARK_COUNT);
        expect(effect.thickness).toBe(4);
        expect(effect.startedAt).toBe(1000);
        expect(effect.color).toBe('#f00');
    });

    it('is deterministic for the same position and thickness', () => {
        const a = createImpact(50, 60, '#0f0', 8, 1);
        const b = createImpact(50, 60, '#0f0', 8, 2);
        expect(a.particles).toEqual(b.particles);
    });
});

describe('impactStillAlive', () => {
    it('expires at IMPACT_DURATION_MS', () => {
        expect(impactStillAlive(0)).toBe(true);
        expect(impactStillAlive(IMPACT_DURATION_MS - 1)).toBe(true);
        expect(impactStillAlive(IMPACT_DURATION_MS)).toBe(false);
        expect(impactStillAlive(IMPACT_DURATION_MS + 10)).toBe(false);
    });
});
