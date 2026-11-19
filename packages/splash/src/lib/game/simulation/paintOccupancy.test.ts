import { describe, expect, it, afterEach } from 'vitest';
import { createInitialState } from '#lib/game/state/SplashStateFactory.js';
import {
    applyOccupancyPaint,
    paintOnState
} from '#lib/game/simulation/paintOccupancy.js';
import { clearHostSim, ensureHostSim } from '#lib/game/simulation/simHost.js';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { cellIndex, isSolid, unpackOccupancyBase64 } from '#lib/mpm/occupancy/index.js';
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
    for (const id of ['paint-live', 'paint-wire', 'paint-phase', 'paint-ai']) {
        clearHostSim(createInitialState(id, players(), { matchMinutes: 1 }));
    }
});

describe('Occupancy Paint stroke', () => {
    it('paintOnState host vs wire parity for Power, occupancy, indicator, and SFX', () => {
        const n = SPLASH_CONSTANTS.GRID_N;
        const cells = [cellIndex(42, 42, n)];

        const host = createInitialState('paint-live', players(), { matchMinutes: 1 });
        host.phase = 'playing';
        ensureHostSim(host);
        const hostBefore = host.seats[0]!.power;
        paintOnState(host, 0, 'build', cells);

        const wire = createInitialState('paint-wire', players(), { matchMinutes: 1 });
        wire.phase = 'playing';
        const wireBefore = wire.seats[0]!.power;
        paintOnState(wire, 0, 'build', cells);

        expect(host.seats[0]!.power).toBe(
            hostBefore - SPLASH_CONSTANTS.BUILD_COST_PER_CELL
        );
        expect(wire.seats[0]!.power).toBe(
            wireBefore - SPLASH_CONSTANTS.BUILD_COST_PER_CELL
        );
        expect(host.seats[0]!.power).toBe(wire.seats[0]!.power);
        expect(host.seats[0]!.paintIndicator).toEqual({
            cell: cells[0],
            mode: 'build',
            active: true
        });
        expect(wire.seats[0]!.paintIndicator).toEqual(host.seats[0]!.paintIndicator);
        expect(host.sfxEvents).toEqual(wire.sfxEvents);
        expect(host.sfxEvents[0]?.kind).toBe('build');
        expect(unpackOccupancyBase64(host.fluid.occupancyB64, n)[cells[0]!]).toBe(
            unpackOccupancyBase64(wire.fluid.occupancyB64, n)[cells[0]!]
        );
        clearHostSim(host);
    });

    it('refuses Paint strokes unless phase is playing', () => {
        const n = SPLASH_CONSTANTS.GRID_N;
        const cells = [cellIndex(40, 40, n)];
        const state = createInitialState('paint-phase', players(), { matchMinutes: 1 });
        state.phase = 'countdown';
        const before = state.seats[0]!.power;
        expect(paintOnState(state, 0, 'build', cells)).toBe(0);
        expect(state.seats[0]!.power).toBe(before);
        expect(state.sfxEvents).toEqual([]);
    });

    it('AI-style core paint mutates live buffer without packing B64', () => {
        const n = SPLASH_CONSTANTS.GRID_N;
        const cells = [cellIndex(41, 41, n)];
        const state = createInitialState('paint-ai', players(), { matchMinutes: 1 });
        state.phase = 'playing';
        const sim = ensureHostSim(state);
        const b64Before = state.fluid.occupancyB64;
        const painted = applyOccupancyPaint(
            state,
            sim.occupancy,
            sim.holeCenters,
            0,
            'build',
            cells,
            sim.params.n
        );
        expect(painted).toBe(1);
        expect(isSolid(sim.occupancy[cells[0]!]!)).toBe(true);
        expect(state.fluid.occupancyB64).toBe(b64Before);
        expect(state.seats[0]!.paintIndicator.active).toBe(true);
        expect(state.sfxEvents[0]?.kind).toBe('build');
        clearHostSim(state);
    });
});
