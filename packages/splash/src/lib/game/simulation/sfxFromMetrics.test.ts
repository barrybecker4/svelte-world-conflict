import { describe, expect, it } from 'vitest';
import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import { sfxEventsFromAudioMetrics } from '$lib/game/simulation/sfxFromMetrics';

describe('sfxEventsFromAudioMetrics', () => {
    it('always emits a flow cue scaled by mean speed', () => {
        const events = sfxEventsFromAudioMetrics({
            impactSum: 0,
            impactMax: 0,
            hitCount: 0,
            meanSpeed: SPLASH_CONSTANTS.FLOW_SFX_FULL_SPEED * 0.5
        });
        expect(events).toEqual([{ kind: 'flow', intensity: 0.5 }]);
    });

    it('emits splash when enough hard wall hits form a glob', () => {
        const events = sfxEventsFromAudioMetrics({
            impactSum: SPLASH_CONSTANTS.SPLASH_SFX_FULL_ENERGY,
            impactMax: 8,
            hitCount: SPLASH_CONSTANTS.SPLASH_SFX_MIN_HITS,
            meanSpeed: 2
        });
        expect(events.some(e => e.kind === 'splash' && e.intensity === 1)).toBe(true);
        expect(events.some(e => e.kind === 'flow')).toBe(true);
    });

    it('skips splash for sparse weak drips', () => {
        const events = sfxEventsFromAudioMetrics({
            impactSum: 10,
            impactMax: 4,
            hitCount: 3,
            meanSpeed: 1
        });
        expect(events.every(e => e.kind === 'flow')).toBe(true);
    });
});
