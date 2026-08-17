import { describe, expect, it } from 'vitest';
import { createInitialState } from '$lib/game/state/SplashStateFactory';
import { reduceSplash, decorateSplashTickAction } from '$lib/game/actions/reduce';
import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import { canPaintCell, cellIndex } from '$lib/mpm/occupancy';
import { ensureHostSim } from '$lib/game/simulation/simHost';
import { clearHostSim } from '$lib/game/simulation/simHost';
import { resolveWinners } from '$lib/game/simulation/winCondition';
import type { Player } from '$lib/game/entities/gameTypes';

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
            isAI: true,
            difficulty: 'easy',
            stealVolume: 0,
            ownDrained: 0
        }
    ];
}

describe('reduceSplash', () => {
    it('recharges power and runs host tick without soup', () => {
        const state = createInitialState('t1', players(), { matchMinutes: 1 });
        state.phase = 'playing';
        state.matchStartedAt = Date.now();
        state.matchEndsAt = Date.now() + 60_000;
        state.countdownEndsAt = Date.now() - 1;
        state.seats[0]!.power = 50;

        reduceSplash(state, { type: 'tickFrame' });
        expect(state.seats[0]!.power).toBeGreaterThan(50);
        expect(state.fluid.particleCount).toBeGreaterThanOrEqual(0);
        expect(state.tick).toBe(1);
        clearHostSim(state);
    });

    it('spends power on build paint', () => {
        const state = createInitialState('t2', players(), { matchMinutes: 1 });
        state.phase = 'playing';
        ensureHostSim(state);
        const n = SPLASH_CONSTANTS.GRID_N;
        const cells = [cellIndex(40, 40, n)];
        const before = state.seats[0]!.power;
        reduceSplash(state, { type: 'paint', slotIndex: 0, mode: 'build', cells });
        expect(state.seats[0]!.power).toBe(before - SPLASH_CONSTANTS.BUILD_COST_PER_CELL);
        clearHostSim(state);
    });

    it('destroy costs more than build', () => {
        expect(SPLASH_CONSTANTS.DESTROY_COST_PER_CELL).toBeGreaterThan(
            SPLASH_CONSTANTS.BUILD_COST_PER_CELL
        );
    });

    it('decorateTickAction attaches soup and scores', () => {
        const state = createInitialState('t3', players(), { matchMinutes: 1 });
        state.phase = 'playing';
        state.players[0]!.stealVolume = 5;
        state.fluid.soupB64 = 'abc';
        const decorated = decorateSplashTickAction(state, { type: 'tickFrame' });
        expect(decorated.type).toBe('tickFrame');
        if (decorated.type === 'tickFrame') {
            expect(decorated.soupB64).toBe('abc');
            expect(decorated.stealByColor?.[0]).toBe(5);
        }
    });

    it('client adopt tick updates scores without host sim', () => {
        const state = createInitialState('t4', players(), { matchMinutes: 1 });
        state.phase = 'playing';
        reduceSplash(state, {
            type: 'tickFrame',
            soupB64: '',
            occupancyB64: state.fluid.occupancyB64,
            particleCount: 0,
            stealByColor: [9, 1],
            ownDrainedByColor: [2, 3],
            powerBySlot: [80, 90],
            phase: 'playing'
        });
        expect(state.players[0]!.stealVolume).toBe(9);
        expect(state.seats[0]!.power).toBe(80);
    });

    it('resolves winners by steal then own-drained', () => {
        const state = createInitialState('t5', players(), { matchMinutes: 1 });
        state.players[0]!.stealVolume = 10;
        state.players[0]!.ownDrained = 5;
        state.players[1]!.stealVolume = 10;
        state.players[1]!.ownDrained = 2;
        expect(resolveWinners(state)).toEqual([1]);
    });

    it('rejects gutter paint cells via canPaintCell', () => {
        const n = SPLASH_CONSTANTS.GRID_N;
        expect(
            canPaintCell(0, 40, n, SPLASH_CONSTANTS.GUTTER_CELLS, [20, 60], 2)
        ).toBe(false);
    });
});
