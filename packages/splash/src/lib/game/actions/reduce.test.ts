import { describe, expect, it, afterEach } from 'vitest';
import { createInitialState } from '#lib/game/state/SplashStateFactory.js';
import { reduceSplash, decorateSplashTickAction } from '#lib/game/actions/reduce.js';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { cellIndex, unpackOccupancyBase64 } from '#lib/mpm/occupancy/index.js';
import { ensureHostSim, clearHostSim, getHostSim } from '#lib/game/simulation/simHost.js';
import { resolveWinners } from '#lib/game/simulation/winCondition.js';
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
            isAI: true,
            difficulty: 'easy',
            stealVolume: 0,
            ownDrained: 0
        }
    ];
}

afterEach(() => {
    // Best-effort: clear any sims created during tests via known gameIds
    for (const id of ['t1', 't2', 't3', 't4', 't5', 't6', 't6b', 't7', 't7b', 't7c', 't8', 't9', 't10']) {
        clearHostSim(createInitialState(id, players(), { matchMinutes: 1 }));
    }
});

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
        state.matchStartedAt = 1_000;
        state.matchEndsAt = 61_000;
        state.players[0]!.stealVolume = 5;
        state.fluid.soupB64 = 'abc';
        state.sfxEvents = [{ kind: 'splash', intensity: 0.7 }];
        state.seats[1]!.paintIndicator = { cell: 99, mode: 'destroy', active: true };
        const decorated = decorateSplashTickAction(state, { type: 'tickFrame' });
        expect(decorated.type).toBe('tickFrame');
        if (decorated.type === 'tickFrame') {
            expect(decorated.soupB64).toBe('abc');
            expect(decorated.stealByColor?.[0]).toBe(5);
            expect(decorated.matchStartedAt).toBe(1_000);
            expect(decorated.matchEndsAt).toBe(61_000);
            expect(decorated.sfxEvents).toEqual([{ kind: 'splash', intensity: 0.7 }]);
            expect(decorated.paintIndicators?.[1]).toEqual({
                cell: 99,
                mode: 'destroy',
                active: true
            });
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
            paintIndicators: [
                { cell: 0, mode: 'build', active: false },
                { cell: 55, mode: 'build', active: true }
            ],
            phase: 'playing',
            matchStartedAt: 2_000,
            matchEndsAt: 62_000
        });
        expect(state.players[0]!.stealVolume).toBe(9);
        expect(state.seats[0]!.power).toBe(80);
        expect(state.seats[1]!.paintIndicator).toEqual({
            cell: 55,
            mode: 'build',
            active: true
        });
        expect(state.matchStartedAt).toBe(2_000);
        expect(state.matchEndsAt).toBe(62_000);
    });

    it('resolves winners by steal then own-drained', () => {
        const state = createInitialState('t5', players(), { matchMinutes: 1 });
        state.players[0]!.stealVolume = 10;
        state.players[0]!.ownDrained = 5;
        state.players[1]!.stealVolume = 10;
        state.players[1]!.ownDrained = 2;
        expect(resolveWinners(state)).toEqual([1]);
    });

    it('setPaintMode updates the seat', () => {
        const state = createInitialState('t6', players(), { matchMinutes: 1 });
        reduceSplash(state, { type: 'setPaintMode', slotIndex: 0, mode: 'destroy' });
        expect(state.seats[0]!.paintMode).toBe('destroy');
    });

    it('setPaintIndicator updates and clears seat indicator', () => {
        const state = createInitialState('t6b', players(), { matchMinutes: 1 });
        reduceSplash(state, {
            type: 'setPaintIndicator',
            slotIndex: 0,
            mode: 'destroy',
            cell: 123,
            active: true
        });
        expect(state.seats[0]!.paintIndicator).toEqual({
            cell: 123,
            mode: 'destroy',
            active: true
        });
        reduceSplash(state, {
            type: 'setPaintIndicator',
            slotIndex: 0,
            mode: 'destroy',
            cell: 123,
            active: false
        });
        expect(state.seats[0]!.paintIndicator.active).toBe(false);
    });

    it('resign drops only that seat while other humans remain', () => {
        const three = [
            ...players(),
            {
                slotIndex: 2,
                name: 'C',
                color: '#7CFF6B',
                isAI: false,
                stealVolume: 0,
                ownDrained: 0
            }
        ];
        const state = createInitialState('t7', three, { matchMinutes: 1 });
        state.phase = 'playing';
        state.seats[0]!.paintIndicator = { cell: 9, mode: 'build', active: true };
        state.players[0]!.stealVolume = 100;
        reduceSplash(state, { type: 'resign', slotIndex: 0 });
        expect(state.phase).toBe('playing');
        expect(state.seats[0]!.active).toBe(false);
        expect(state.seats[0]!.paintIndicator.active).toBe(false);
        expect(state.seats[1]!.active).toBe(true);
        expect(state.seats[2]!.active).toBe(true);
    });

    it('resign finishes when fewer than two active seats remain', () => {
        const twoHumans: Player[] = [
            {
                slotIndex: 0,
                name: 'A',
                color: '#51B8FF',
                isAI: false,
                stealVolume: 100,
                ownDrained: 0
            },
            {
                slotIndex: 1,
                name: 'B',
                color: '#FF6B6B',
                isAI: false,
                stealVolume: 1,
                ownDrained: 0
            }
        ];
        const state = createInitialState('t7b', twoHumans, { matchMinutes: 1 });
        state.phase = 'playing';
        state.seats[0]!.paintIndicator = { cell: 9, mode: 'build', active: true };
        reduceSplash(state, { type: 'resign', slotIndex: 0 });
        expect(state.phase).toBe('finished');
        expect(state.winnerSlotIndices).toEqual([1]);
        expect(state.seats[0]!.paintIndicator.active).toBe(false);
        expect(getHostSim(state)).toBeUndefined();
    });

    it('resign ends with no winners when every human is dropped', () => {
        const state = createInitialState('t7c', players(), { matchMinutes: 1 });
        state.phase = 'playing';
        reduceSplash(state, { type: 'resign', slotIndex: 0 });
        expect(state.phase).toBe('finished');
        expect(state.winnerSlotIndices).toEqual([]);
        expect(state.seats[0]!.active).toBe(false);
    });

    it('idleTimeout finishes with current winners and clears indicators', () => {
        const state = createInitialState('t8', players(), { matchMinutes: 1 });
        state.seats[0]!.paintIndicator = { cell: 4, mode: 'build', active: true };
        state.players[0]!.stealVolume = 3;
        reduceSplash(state, { type: 'idleTimeout' });
        expect(state.phase).toBe('finished');
        expect(state.winnerSlotIndices).toEqual([0]);
        expect(state.seats[0]!.paintIndicator.active).toBe(false);
    });

    it('paints occupancy without host sim', () => {
        const state = createInitialState('t9', players(), { matchMinutes: 1 });
        state.phase = 'playing';
        const n = SPLASH_CONSTANTS.GRID_N;
        const before = state.seats[0]!.power;
        reduceSplash(state, {
            type: 'paint',
            slotIndex: 0,
            mode: 'build',
            cells: [cellIndex(40, 40, n)]
        });
        expect(state.seats[0]!.power).toBe(before - SPLASH_CONSTANTS.BUILD_COST_PER_CELL);
        expect(state.fluid.occupancyB64.length).toBeGreaterThan(0);
        const occ = unpackOccupancyBase64(state.fluid.occupancyB64, n);
        expect(occ[cellIndex(40, 40, n)]).toBe(1);
    });

    it('adopt with empty soupB64 still writes occupancy', () => {
        const state = createInitialState('t10', players(), { matchMinutes: 1 });
        const occ = state.fluid.occupancyB64;
        reduceSplash(state, {
            type: 'tickFrame',
            soupB64: '',
            occupancyB64: occ,
            particleCount: 0,
            phase: 'countdown'
        });
        expect(state.fluid.soupB64).toBe('');
        expect(state.fluid.occupancyB64).toBe(occ);
        expect(state.phase).toBe('countdown');
    });

    it('adopt throws on short stealByColor', () => {
        const state = createInitialState('t4', players(), { matchMinutes: 1 });
        expect(() =>
            reduceSplash(state, {
                type: 'tickFrame',
                soupB64: '',
                stealByColor: [1],
                phase: 'playing'
            })
        ).toThrow(/stealByColor length/);
    });
});
