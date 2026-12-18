import { describe, expect, it } from 'vitest';
import { pickLocalBootState } from './localBootState.js';
import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';

function stubState(overrides: Partial<SpaceWarState> & Pick<SpaceWarState, 'gameId' | 'tick' | 'phase'>): SpaceWarState {
    return {
        gameplaySettings: {
            planetCount: 0,
            worldWidth: 1000,
            worldHeight: 1000,
            gravityMultiplier: 1,
            phaserRange: 300,
            shipMaxSpeed: 8,
            shipThrustAccel: 0.4,
            respawnDelaySec: 3,
            matchMinutes: 5
        },
        countdownTicksRemaining: 0,
        matchTicksRemaining: 6000,
        worldWidth: 1000,
        worldHeight: 1000,
        players: [{ slotIndex: 0, name: 'A', color: '#f00', isAI: false, kills: 0, deaths: 0 }],
        ships: {},
        planets: [],
        photons: [],
        explosions: [],
        nextPhotonId: 1,
        nextExplosionId: 1,
        rngSeed: 'sw-test',
        rngState: null,
        actionSeq: 0,
        ...overrides
    };
}

describe('pickLocalBootState (#500)', () => {
    it('prefers a mid-match checkpoint over the initial KV state', () => {
        const initial = stubState({
            gameId: 'sw-1',
            tick: 0,
            phase: 'playing',
            matchTicksRemaining: 6000,
            players: [{ slotIndex: 0, name: 'A', color: '#f00', isAI: false, kills: 0, deaths: 0 }]
        });
        const checkpoint = stubState({
            gameId: 'sw-1',
            tick: 1800,
            phase: 'playing',
            matchTicksRemaining: 4200,
            players: [{ slotIndex: 0, name: 'A', color: '#f00', isAI: false, kills: 2, deaths: 1 }]
        });

        const boot = pickLocalBootState(initial, checkpoint);
        expect(boot.tick).toBe(1800);
        expect(boot.matchTicksRemaining).toBe(4200);
        expect(boot.players[0]?.kills).toBe(2);
        expect(boot.players[0]?.deaths).toBe(1);
    });

    it('keeps initial when checkpoint is null', () => {
        const initial = stubState({ gameId: 'sw-1', tick: 0, phase: 'playing' });
        expect(pickLocalBootState(initial, null)).toBe(initial);
    });

    it('keeps initial when checkpoint is for a different gameId', () => {
        const initial = stubState({ gameId: 'sw-1', tick: 0, phase: 'playing' });
        const checkpoint = stubState({ gameId: 'sw-other', tick: 100, phase: 'playing' });
        expect(pickLocalBootState(initial, checkpoint)).toBe(initial);
    });

    it('keeps initial when checkpoint is not ahead', () => {
        const initial = stubState({ gameId: 'sw-1', tick: 50, phase: 'playing' });
        const checkpoint = stubState({ gameId: 'sw-1', tick: 50, phase: 'playing' });
        expect(pickLocalBootState(initial, checkpoint)).toBe(initial);
    });

    it('prefers checkpoint that left countdown while initial is still countdown', () => {
        const initial = stubState({ gameId: 'sw-1', tick: 0, phase: 'countdown' });
        const checkpoint = stubState({ gameId: 'sw-1', tick: 0, phase: 'playing' });
        expect(pickLocalBootState(initial, checkpoint).phase).toBe('playing');
    });
});
