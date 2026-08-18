import { describe, expect, it } from 'vitest';
import type { RenderMethod } from '$lib/game/constants/gameConstants';
import { resolveGameplaySettings } from './SplashStateFactory';

describe('resolveGameplaySettings', () => {
    it('defaults match time and particle render method', () => {
        expect(resolveGameplaySettings()).toEqual({
            matchMinutes: 2,
            renderMethod: 'particle'
        });
    });

    it('keeps splat-threshold when requested', () => {
        expect(resolveGameplaySettings({ matchMinutes: 4, renderMethod: 'splat-threshold' })).toEqual({
            matchMinutes: 4,
            renderMethod: 'splat-threshold'
        });
    });

    it('falls back from unknown render methods', () => {
        expect(
            resolveGameplaySettings({ renderMethod: 'marching-squares' as RenderMethod }).renderMethod
        ).toBe('particle');
    });
});
