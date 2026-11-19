import { describe, expect, it, afterEach } from 'vitest';
import { createInitialState } from '#lib/game/state/SplashStateFactory.js';
import { simulateHostTick } from '#lib/game/simulation/tick.js';
import { clearHostSim, getHostSim, ensureHostSim } from '#lib/game/simulation/simHost.js';
import type { Player } from '#lib/game/entities/gameTypes.js';

function players(): Player[] {
    return [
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
            name: 'B',
            color: '#FF6B6B',
            isAI: false,
            stealVolume: 0,
            ownDrained: 0
        }
    ];
}

afterEach(() => {
    for (const id of ['tick-1', 'tick-2', 'tick-3']) {
        clearHostSim(createInitialState(id, players(), { matchMinutes: 1 }));
    }
});

describe('simulateHostTick', () => {
    it('advances countdown to playing', () => {
        const state = createInitialState('tick-1', players(), { matchMinutes: 1 });
        const now = 10_000;
        state.countdownEndsAt = now;
        simulateHostTick(state, now);
        expect(state.phase).toBe('playing');
        expect(state.matchStartedAt).toBe(now);
        expect(state.matchEndsAt).toBe(now + 60_000);
    });

    it('recharges power while playing', () => {
        const state = createInitialState('tick-2', players(), { matchMinutes: 1 });
        state.phase = 'playing';
        state.matchEndsAt = Date.now() + 60_000;
        state.seats[0]!.power = 50;
        simulateHostTick(state, Date.now());
        expect(state.seats[0]!.power).toBeGreaterThan(50);
        clearHostSim(state);
    });

    it('finishes when match clock ends and clears host sim', () => {
        const state = createInitialState('tick-3', players(), { matchMinutes: 1 });
        state.phase = 'playing';
        state.matchEndsAt = 1000;
        ensureHostSim(state);
        expect(getHostSim(state)).toBeDefined();
        simulateHostTick(state, 1000);
        expect(state.phase).toBe('finished');
        expect(state.winnerSlotIndices.length).toBeGreaterThan(0);
        expect(getHostSim(state)).toBeUndefined();
    });
});
