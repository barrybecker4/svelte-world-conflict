import { describe, expect, it, afterEach } from 'vitest';
import { createInitialState } from '#lib/game/state/SplashStateFactory.js';
import {
    clearHostSim,
    ensureHostSim,
    getHostSim
} from '#lib/game/simulation/simHost.js';
import type { Player } from '#lib/game/entities/gameTypes.js';

function twoPlayers(): Player[] {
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
    for (const id of ['sim-a', 'sim-b', 'sim-rng']) {
        clearHostSim(createInitialState(id, twoPlayers(), { matchMinutes: 1 }));
    }
});

describe('simHost', () => {
    it('keys host sims by gameId so matches do not collide', () => {
        const a = createInitialState('sim-a', twoPlayers(), { matchMinutes: 1 });
        const b = createInitialState('sim-b', twoPlayers(), { matchMinutes: 1 });
        a.rngSeed = 42;
        b.rngSeed = 42;
        a.rngState = 42;
        b.rngState = 42;

        const simA = ensureHostSim(a);
        const simB = ensureHostSim(b);
        expect(simA).not.toBe(simB);
        clearHostSim(a);
        expect(getHostSim(a)).toBeUndefined();
        expect(getHostSim(b)).toBe(simB);
        clearHostSim(b);
    });

    it('hydrates rngState of 0 without falling back to seed', () => {
        const state = createInitialState('sim-rng', twoPlayers(), { matchMinutes: 1 });
        state.rngSeed = 99;
        state.rngState = 0;
        const sim = ensureHostSim(state);
        expect(sim.rngState).toBe(0);
        clearHostSim(state);
    });
});
