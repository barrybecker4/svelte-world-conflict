import { describe, expect, it } from 'vitest';
import { pickLocalBootState } from './localBootState.js';
import type { SplashState } from '#lib/game/entities/gameTypes.js';

function stubState(
    overrides: Partial<SplashState> & Pick<SplashState, 'gameId' | 'tick' | 'phase'>
): SplashState {
    return {
        actionSeq: 0,
        players: [
            {
                slotIndex: 0,
                name: 'A',
                color: '#f00',
                isAI: false,
                stealVolume: 0,
                ownDrained: 0
            }
        ],
        seats: [
            {
                slotIndex: 0,
                power: 100,
                paintMode: 'build',
                paintIndicator: { cell: 0, mode: 'build', active: false },
                active: true
            }
        ],
        settings: {
            matchMinutes: 2,
            renderMethod: 'particle',
            powerRegenPerSec: 10,
            spawnSpeed: 1,
            viscosity: 0.2,
            maxParticles: 3500,
            gridN: 80
        },
        matchStartedAt: null,
        matchEndsAt: null,
        countdownEndsAt: null,
        winnerSlotIndices: [],
        fluid: { soupB64: '', occupancyB64: '', particleCount: 0 },
        sfxEvents: [],
        rngSeed: 1,
        rngState: 1,
        ...overrides
    };
}

describe('pickLocalBootState (#524)', () => {
    it('prefers a mid-match checkpoint over the initial KV state', () => {
        const initial = stubState({
            gameId: 'sp-1',
            tick: 0,
            phase: 'playing',
            matchEndsAt: 120_000,
            players: [
                {
                    slotIndex: 0,
                    name: 'A',
                    color: '#f00',
                    isAI: false,
                    stealVolume: 0,
                    ownDrained: 0
                }
            ]
        });
        const checkpoint = stubState({
            gameId: 'sp-1',
            tick: 450,
            phase: 'playing',
            matchEndsAt: 90_000,
            players: [
                {
                    slotIndex: 0,
                    name: 'A',
                    color: '#f00',
                    isAI: false,
                    stealVolume: 168,
                    ownDrained: 2219
                }
            ],
            fluid: { soupB64: 'abc', occupancyB64: 'dam', particleCount: 12 }
        });

        const boot = pickLocalBootState(initial, checkpoint);
        expect(boot.tick).toBe(450);
        expect(boot.matchEndsAt).toBe(90_000);
        expect(boot.players[0]?.stealVolume).toBe(168);
        expect(boot.players[0]?.ownDrained).toBe(2219);
        expect(boot.fluid.occupancyB64).toBe('dam');
    });

    it('keeps initial when checkpoint is null', () => {
        const initial = stubState({ gameId: 'sp-1', tick: 0, phase: 'playing' });
        expect(pickLocalBootState(initial, null)).toBe(initial);
    });

    it('keeps initial when checkpoint is for a different gameId', () => {
        const initial = stubState({ gameId: 'sp-1', tick: 0, phase: 'playing' });
        const checkpoint = stubState({ gameId: 'sp-other', tick: 100, phase: 'playing' });
        expect(pickLocalBootState(initial, checkpoint)).toBe(initial);
    });

    it('keeps initial when checkpoint is not ahead', () => {
        const initial = stubState({ gameId: 'sp-1', tick: 50, phase: 'playing' });
        const checkpoint = stubState({ gameId: 'sp-1', tick: 50, phase: 'playing' });
        expect(pickLocalBootState(initial, checkpoint)).toBe(initial);
    });

    it('prefers checkpoint that left countdown while initial is still countdown', () => {
        const initial = stubState({ gameId: 'sp-1', tick: 0, phase: 'countdown' });
        const checkpoint = stubState({ gameId: 'sp-1', tick: 0, phase: 'playing' });
        expect(pickLocalBootState(initial, checkpoint).phase).toBe('playing');
    });
});
