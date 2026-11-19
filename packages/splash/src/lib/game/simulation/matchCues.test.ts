import { describe, expect, it } from 'vitest';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { createInitialState } from '#lib/game/state/SplashStateFactory.js';
import {
    beginTickCues,
    cuesFromAudioMetrics,
    publishHostTickCues,
    recordPaintCue
} from './matchCues';

function emptyState() {
    return createInitialState(
        'cues',
        [
            {
                slotIndex: 0,
                name: 'A',
                color: '#51B8FF',
                isAI: false,
                stealVolume: 0,
                ownDrained: 0
            }
        ],
        { matchMinutes: 1 }
    );
}

describe('matchCues', () => {
    it('recordPaintCue ignores zero painted cells', () => {
        const state = emptyState();
        recordPaintCue(state, 'build', 0);
        expect(state.sfxEvents).toEqual([]);
    });

    it('recordPaintCue replaces prior fluid cues', () => {
        const state = emptyState();
        state.sfxEvents = [{ kind: 'flow', intensity: 0.5 }];
        recordPaintCue(state, 'build', 3);
        expect(state.sfxEvents).toEqual([{ kind: 'build', intensity: 0.5 }]);
        recordPaintCue(state, 'destroy', 6);
        expect(state.sfxEvents).toEqual([{ kind: 'destroy', intensity: 1 }]);
    });

    it('cuesFromAudioMetrics always emits flow scaled by mean speed', () => {
        const events = cuesFromAudioMetrics({
            impactSum: 0,
            impactMax: 0,
            hitCount: 0,
            meanSpeed: SPLASH_CONSTANTS.FLOW_SFX_FULL_SPEED * 0.5
        });
        expect(events).toEqual([{ kind: 'flow', intensity: 0.5 }]);
    });

    it('cuesFromAudioMetrics emits splash for clustered hard hits', () => {
        const events = cuesFromAudioMetrics({
            impactSum: SPLASH_CONSTANTS.SPLASH_SFX_FULL_ENERGY,
            impactMax: 8,
            hitCount: SPLASH_CONSTANTS.SPLASH_SFX_MIN_HITS,
            meanSpeed: 2
        });
        expect(events.some(e => e.kind === 'splash' && e.intensity === 1)).toBe(true);
        expect(events.some(e => e.kind === 'flow')).toBe(true);
    });

    it('cuesFromAudioMetrics skips splash for sparse weak drips', () => {
        const events = cuesFromAudioMetrics({
            impactSum: 10,
            impactMax: 4,
            hitCount: 3,
            meanSpeed: 1
        });
        expect(events.every(e => e.kind === 'flow')).toBe(true);
    });

    it('publishHostTickCues appends fluid cues without wiping paint', () => {
        const state = emptyState();
        beginTickCues(state);
        recordPaintCue(state, 'build', 3);
        publishHostTickCues(state, {
            impactSum: 0,
            impactMax: 0,
            hitCount: 0,
            meanSpeed: SPLASH_CONSTANTS.FLOW_SFX_FULL_SPEED
        });
        expect(state.sfxEvents[0]).toEqual({ kind: 'build', intensity: 0.5 });
        expect(state.sfxEvents.some(e => e.kind === 'flow')).toBe(true);
    });
});
