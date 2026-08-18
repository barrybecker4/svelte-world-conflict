import { describe, expect, it } from 'vitest';
import type { RenderMethod } from '$lib/game/constants/gameConstants';
import { resolveGameplaySettings } from './SplashStateFactory';

describe('resolveGameplaySettings', () => {
    it('defaults match time, particle render, stream speed, and viscosity', () => {
        expect(resolveGameplaySettings()).toEqual({
            matchMinutes: 2,
            renderMethod: 'particle',
            spawnSpeed: 3,
            viscosity: 0.35
        });
    });

    it('keeps splat-threshold, spawn speed, and viscosity when requested', () => {
        expect(
            resolveGameplaySettings({
                matchMinutes: 4,
                renderMethod: 'splat-threshold',
                spawnSpeed: 6,
                viscosity: 0.1
            })
        ).toEqual({
            matchMinutes: 4,
            renderMethod: 'splat-threshold',
            spawnSpeed: 6,
            viscosity: 0.1
        });
    });

    it('falls back from unknown render methods', () => {
        expect(
            resolveGameplaySettings({ renderMethod: 'marching-squares' as RenderMethod }).renderMethod
        ).toBe('particle');
    });

    it('clamps spawn speed to the configured range', () => {
        expect(resolveGameplaySettings({ spawnSpeed: 1 }).spawnSpeed).toBe(2);
        expect(resolveGameplaySettings({ spawnSpeed: 99 }).spawnSpeed).toBe(8);
    });

    it('ignores non-finite spawn speed', () => {
        expect(resolveGameplaySettings({ spawnSpeed: Number.NaN }).spawnSpeed).toBe(3);
        expect(
            resolveGameplaySettings({ spawnSpeed: 'fast' as unknown as number }).spawnSpeed
        ).toBe(3);
    });

    it('clamps viscosity to the configured range', () => {
        expect(resolveGameplaySettings({ viscosity: -1 }).viscosity).toBe(0);
        expect(resolveGameplaySettings({ viscosity: 2 }).viscosity).toBe(0.8);
    });

    it('ignores non-finite viscosity', () => {
        expect(resolveGameplaySettings({ viscosity: Number.NaN }).viscosity).toBe(0.35);
        expect(
            resolveGameplaySettings({ viscosity: 'thick' as unknown as number }).viscosity
        ).toBe(0.35);
    });
});
