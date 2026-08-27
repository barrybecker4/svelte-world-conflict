import { describe, expect, it } from 'vitest';
import { createInitialState } from '$lib/game/state/SplashStateFactory';
import { pushPaintSfx } from './paintSfx';

describe('pushPaintSfx', () => {
    it('ignores zero painted cells', () => {
        const state = createInitialState(
            'sfx',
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
        pushPaintSfx(state, 'build', 0);
        expect(state.sfxEvents).toEqual([]);
    });

    it('pushes build/destroy and replaces prior paint cues', () => {
        const state = createInitialState(
            'sfx2',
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
        state.sfxEvents = [{ kind: 'flow', intensity: 0.5 }];
        pushPaintSfx(state, 'build', 3);
        expect(state.sfxEvents).toEqual([{ kind: 'build', intensity: 0.5 }]);
        pushPaintSfx(state, 'destroy', 6);
        expect(state.sfxEvents).toEqual([{ kind: 'destroy', intensity: 1 }]);
    });
});
