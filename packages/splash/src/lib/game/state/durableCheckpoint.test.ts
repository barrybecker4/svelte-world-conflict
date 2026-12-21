import { describe, expect, it } from 'vitest';
import { splashDurableCheckpointKey } from './durableCheckpoint.js';
import type { SplashState } from '#lib/game/entities/gameTypes.js';

function stubState(overrides: Partial<SplashState> = {}): SplashState {
    return {
        gameId: 'sp-1',
        actionSeq: 0,
        phase: 'playing',
        tick: 0,
        players: [
            {
                slotIndex: 0,
                name: 'A',
                color: '#f00',
                isAI: false,
                stealVolume: 0,
                ownDrained: 0
            },
            {
                slotIndex: 1,
                name: 'B',
                color: '#0f0',
                isAI: true,
                stealVolume: 0,
                ownDrained: 0
            }
        ],
        seats: [],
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
        fluid: { soupB64: '', occupancyB64: 'base-occ', particleCount: 0 },
        sfxEvents: [],
        rngSeed: 1,
        rngState: 1,
        ...overrides
    };
}

describe('splashDurableCheckpointKey', () => {
    it('changes when steal or own drained increase past an integer boundary', () => {
        const base = stubState();
        const afterSteal = stubState({
            players: [
                {
                    slotIndex: 0,
                    name: 'A',
                    color: '#f00',
                    isAI: false,
                    stealVolume: 1.2,
                    ownDrained: 0
                },
                {
                    slotIndex: 1,
                    name: 'B',
                    color: '#0f0',
                    isAI: true,
                    stealVolume: 0,
                    ownDrained: 0.4
                }
            ]
        });
        expect(splashDurableCheckpointKey(afterSteal)).not.toBe(splashDurableCheckpointKey(base));
    });

    it('changes when occupancy (dams) change', () => {
        const base = stubState({ fluid: { soupB64: '', occupancyB64: 'aaa', particleCount: 0 } });
        const afterPaint = stubState({
            fluid: { soupB64: '', occupancyB64: 'bbb', particleCount: 0 }
        });
        expect(splashDurableCheckpointKey(afterPaint)).not.toBe(splashDurableCheckpointKey(base));
    });

    it('changes when phase changes', () => {
        const playing = stubState({ phase: 'playing' });
        const finished = stubState({ phase: 'finished' });
        expect(splashDurableCheckpointKey(finished)).not.toBe(splashDurableCheckpointKey(playing));
    });

    it('stays stable across tick-only / fractional score progress', () => {
        const a = stubState({
            tick: 10,
            players: [
                {
                    slotIndex: 0,
                    name: 'A',
                    color: '#f00',
                    isAI: false,
                    stealVolume: 3.1,
                    ownDrained: 1.2
                },
                {
                    slotIndex: 1,
                    name: 'B',
                    color: '#0f0',
                    isAI: true,
                    stealVolume: 0.4,
                    ownDrained: 2.1
                }
            ]
        });
        const b = stubState({
            tick: 20,
            players: [
                {
                    slotIndex: 0,
                    name: 'A',
                    color: '#f00',
                    isAI: false,
                    stealVolume: 3.4,
                    ownDrained: 1.4
                },
                {
                    slotIndex: 1,
                    name: 'B',
                    color: '#0f0',
                    isAI: true,
                    stealVolume: 0.5,
                    ownDrained: 2.4
                }
            ]
        });
        // Totals stay in [3,4) steal and [3,4) own after flooring.
        expect(splashDurableCheckpointKey(a)).toBe(splashDurableCheckpointKey(b));
    });
});
