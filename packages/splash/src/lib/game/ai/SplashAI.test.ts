import { describe, expect, it, afterEach } from 'vitest';
import { createInitialState } from '$lib/game/state/SplashStateFactory';
import { processSplashAI, colorIndexForSlot } from '$lib/game/ai/SplashAI';
import { clearHostSim, ensureHostSim } from '$lib/game/simulation/simHost';
import { holeCentersForPlayers } from '$lib/game/simulation/arenaLayout';
import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { Player } from '$lib/game/entities/gameTypes';

afterEach(() => {
    clearHostSim(
        createInitialState('ai-gap', [
            {
                slotIndex: 0,
                name: 'A',
                color: '#51B8FF',
                isAI: false,
                stealVolume: 0,
                ownDrained: 0
            },
            {
                slotIndex: 2,
                name: 'CPU',
                color: '#FF6B6B',
                isAI: true,
                difficulty: 'easy',
                stealVolume: 0,
                ownDrained: 0
            }
        ])
    );
});

describe('SplashAI', () => {
    it('maps slot gap 0,2 to color index 1 (not mid-grid)', () => {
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
                slotIndex: 2,
                name: 'CPU',
                color: '#FF6B6B',
                isAI: true,
                difficulty: 'easy',
                stealVolume: 0,
                ownDrained: 0
            }
        ];
        const state = createInitialState('ai-gap', players, { matchMinutes: 1 });
        expect(colorIndexForSlot(state, 2)).toBe(1);

        const n = SPLASH_CONSTANTS.GRID_N;
        const centers = holeCentersForPlayers(2, n);
        const mid = Math.floor(n / 2);
        expect(centers[1]).not.toBe(mid);

        state.phase = 'playing';
        state.rngState = 1;
        const sim = ensureHostSim(state);
        // Force AI to paint every tick
        state.players[1]!.difficulty = 'hard';
        // hard paintChance 0.75 — seed rng until it paints, or call with forced path via color check
        expect(sim.holeCenters[1]).toBe(centers[1]);

        let painted = false;
        for (let attempt = 0; attempt < 40 && !painted; attempt++) {
            processSplashAI(state, sim);
            const seat = state.seats.find(s => s.slotIndex === 2);
            if (seat?.paintIndicator.active) {
                painted = true;
                expect(seat.paintIndicator.mode === 'build' || seat.paintIndicator.mode === 'destroy').toBe(
                    true
                );
            }
        }
        expect(painted).toBe(true);
        clearHostSim(state);
    });

    it('throws when AI difficulty is missing', () => {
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
        const state = createInitialState('ai-diff', players, { matchMinutes: 1 });
        // createInitialState fills difficulty for AI; strip it to simulate bad KV
        delete state.players[1]!.difficulty;
        state.phase = 'playing';
        const sim = ensureHostSim(state);
        expect(() => processSplashAI(state, sim)).toThrow(/missing difficulty/);
        clearHostSim(state);
    });
});
