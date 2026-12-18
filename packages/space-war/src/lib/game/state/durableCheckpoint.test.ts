import { describe, expect, it } from 'vitest';
import { spaceWarDurableCheckpointKey } from './durableCheckpoint.js';
import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';

function stubState(overrides: Partial<SpaceWarState> = {}): SpaceWarState {
    return {
        gameId: 'sw-1',
        phase: 'playing',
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
        players: [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false, kills: 0, deaths: 0 },
            { slotIndex: 1, name: 'B', color: '#0f0', isAI: true, kills: 0, deaths: 0 }
        ],
        ships: {},
        planets: [],
        photons: [],
        explosions: [],
        tick: 0,
        nextPhotonId: 1,
        nextExplosionId: 1,
        rngSeed: 'sw-1',
        rngState: null,
        actionSeq: 0,
        ...overrides
    };
}

describe('spaceWarDurableCheckpointKey', () => {
    it('changes when kills or deaths increase', () => {
        const base = stubState();
        const afterKill = stubState({
            players: [
                { slotIndex: 0, name: 'A', color: '#f00', isAI: false, kills: 1, deaths: 0 },
                { slotIndex: 1, name: 'B', color: '#0f0', isAI: true, kills: 0, deaths: 1 }
            ]
        });
        expect(spaceWarDurableCheckpointKey(afterKill)).not.toBe(spaceWarDurableCheckpointKey(base));
    });

    it('changes when phase changes', () => {
        const playing = stubState({ phase: 'playing' });
        const finished = stubState({ phase: 'finished' });
        expect(spaceWarDurableCheckpointKey(finished)).not.toBe(spaceWarDurableCheckpointKey(playing));
    });

    it('stays stable across tick-only progress', () => {
        const a = stubState({ tick: 10, matchTicksRemaining: 5990 });
        const b = stubState({ tick: 20, matchTicksRemaining: 5980 });
        expect(spaceWarDurableCheckpointKey(a)).toBe(spaceWarDurableCheckpointKey(b));
    });
});
