import { describe, expect, it } from 'vitest';
import type { RenderMethod } from '#lib/game/constants/gameConstants.js';
import { createInitialState, resolveGameplaySettings } from './SplashStateFactory';
import type { Player } from '#lib/game/entities/gameTypes.js';

describe('resolveGameplaySettings', () => {
    it('defaults match time, render, power regen, stream speed, and viscosity', () => {
        expect(resolveGameplaySettings()).toEqual({
            matchMinutes: 2,
            renderMethod: 'splat-threshold',
            powerRegenPerSec: 10,
            spawnSpeed: 0.75,
            viscosity: 0.35,
            maxParticles: 3500,
            gridN: 80
        });
    });

    it('keeps splat-threshold, regen, spawn speed, and viscosity when requested', () => {
        expect(
            resolveGameplaySettings({
                matchMinutes: 4,
                renderMethod: 'splat-threshold',
                powerRegenPerSec: 14,
                spawnSpeed: 2,
                viscosity: 0.1,
                maxParticles: 5000,
                gridN: 100
            })
        ).toEqual({
            matchMinutes: 4,
            renderMethod: 'splat-threshold',
            powerRegenPerSec: 14,
            spawnSpeed: 2,
            viscosity: 0.1,
            maxParticles: 5000,
            gridN: 100
        });
    });

    it('falls back from unknown render methods', () => {
        expect(
            resolveGameplaySettings({ renderMethod: 'marching-squares' as RenderMethod })
                .renderMethod
        ).toBe('splat-threshold');
    });

    it('clamps spawn speed to the configured range', () => {
        expect(resolveGameplaySettings({ spawnSpeed: 0.25 }).spawnSpeed).toBe(0.25);
        expect(resolveGameplaySettings({ spawnSpeed: 99 }).spawnSpeed).toBe(2);
    });

    it('clamps power regen to the configured range', () => {
        expect(resolveGameplaySettings({ powerRegenPerSec: 1 }).powerRegenPerSec).toBe(2);
        expect(resolveGameplaySettings({ powerRegenPerSec: 99 }).powerRegenPerSec).toBe(20);
    });

    it('ignores non-finite power regen', () => {
        expect(resolveGameplaySettings({ powerRegenPerSec: Number.NaN }).powerRegenPerSec).toBe(10);
        expect(
            resolveGameplaySettings({ powerRegenPerSec: 'fast' as unknown as number })
                .powerRegenPerSec
        ).toBe(10);
    });

    it('ignores non-finite spawn speed', () => {
        expect(resolveGameplaySettings({ spawnSpeed: Number.NaN }).spawnSpeed).toBe(0.75);
        expect(
            resolveGameplaySettings({ spawnSpeed: 'fast' as unknown as number }).spawnSpeed
        ).toBe(0.75);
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

    it('clamps max particles to the configured range', () => {
        expect(resolveGameplaySettings({ maxParticles: 500 }).maxParticles).toBe(1000);
        expect(resolveGameplaySettings({ maxParticles: 99999 }).maxParticles).toBe(8000);
    });

    it('clamps grid resolution to the configured range', () => {
        expect(resolveGameplaySettings({ gridN: 50 }).gridN).toBe(70);
        expect(resolveGameplaySettings({ gridN: 200 }).gridN).toBe(120);
    });

    it('ignores non-finite max particles and grid resolution', () => {
        expect(resolveGameplaySettings({ maxParticles: Number.NaN }).maxParticles).toBe(3500);
        expect(resolveGameplaySettings({ gridN: Number.NaN }).gridN).toBe(80);
    });
});

describe('createInitialState', () => {
    it('stores gameId and defaults AI difficulty', () => {
        const players: Player[] = [
            {
                slotIndex: 0,
                name: 'A',
                color: '#51B8FF',
                isAI: false,
                stealVolume: 0,
                ownDrained: 0
            },
            {
                slotIndex: 1,
                name: 'CPU',
                color: '#FF6B6B',
                isAI: true,
                stealVolume: 0,
                ownDrained: 0
            }
        ];
        const state = createInitialState('match-42', players, { matchMinutes: 2 });
        expect(state.gameId).toBe('match-42');
        expect(state.players[1]!.difficulty).toBe('easy');
        expect(state.phase).toBe('countdown');
    });
});
