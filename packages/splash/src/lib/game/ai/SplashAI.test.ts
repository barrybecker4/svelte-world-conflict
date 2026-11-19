import { describe, expect, it, afterEach } from 'vitest';
import { createInitialState } from '#lib/game/state/SplashStateFactory.js';
import { processSplashAI, colorIndexForSlot, selectStealTarget } from '#lib/game/ai/SplashAI.js';
import { DIFFICULTY } from '#lib/game/ai/aiDifficultyConfig.js';
import { clearHostSim, ensureHostSim } from '#lib/game/simulation/simHost.js';
import { holeCentersForPlayers } from '#lib/game/simulation/arenaLayout.js';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { cellIndex, isSolid } from '#lib/mpm/occupancy/index.js';
import { canPaintSplashCell } from '#lib/game/simulation/paintOccupancy.js';
import type { Player } from '#lib/game/entities/gameTypes.js';

const hardBaseline = { ...DIFFICULTY.hard };
const mediumBaseline = { ...DIFFICULTY.medium };

afterEach(() => {
    Object.assign(DIFFICULTY.hard, hardBaseline);
    Object.assign(DIFFICULTY.medium, mediumBaseline);
});

function human(slotIndex: number, name: string, color: string): Player {
    return {
        slotIndex,
        name,
        color,
        isAI: false,
        stealVolume: 0,
        ownDrained: 0
    };
}

function ai(slotIndex: number, name: string, color: string, difficulty: 'easy' | 'medium' | 'hard'): Player {
    return {
        slotIndex,
        name,
        color,
        isAI: true,
        difficulty,
        stealVolume: 0,
        ownDrained: 0
    };
}

afterEach(() => {
    clearHostSim(
        createInitialState('ai-gap', [
            human(0, 'A', '#51B8FF'),
            ai(2, 'CPU', '#FF6B6B', 'easy')
        ])
    );
});

describe('selectStealTarget', () => {
    it('picks nearest rival by X when not cycling', () => {
        const centers = [10, 40, 70];
        expect(selectStealTarget(centers, 0, 10, false, 0, 0)).toBe(1);
        expect(selectStealTarget(centers, 0, 10, false, 999, 0)).toBe(1);
    });

    it('cycles rivals every 40 ticks when enabled', () => {
        const centers = [10, 40, 70];
        // rivals for color 0: [1, 2]
        expect(selectStealTarget(centers, 0, 10, true, 0, 0)).toBe(1);
        expect(selectStealTarget(centers, 0, 10, true, 39, 0)).toBe(1);
        expect(selectStealTarget(centers, 0, 10, true, 40, 0)).toBe(2);
        expect(selectStealTarget(centers, 0, 10, true, 79, 0)).toBe(2);
        expect(selectStealTarget(centers, 0, 10, true, 80, 0)).toBe(1);
    });
});

describe('SplashAI', () => {
    it('maps slot gap 0,2 to color index 1 (not mid-grid)', () => {
        const players: Player[] = [
            human(0, 'A', '#51B8FF'),
            ai(2, 'CPU', '#FF6B6B', 'easy')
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
        state.players[1]!.difficulty = 'hard';
        expect(sim.holeCenters[1]).toBe(centers[1]);

        let painted = false;
        for (let attempt = 0; attempt < 40 && !painted; attempt++) {
            processSplashAI(state, sim);
            const seat = state.seats.find(s => s.slotIndex === 2);
            if (seat?.paintIndicator.active) {
                painted = true;
                expect(
                    seat.paintIndicator.mode === 'build' || seat.paintIndicator.mode === 'destroy'
                ).toBe(true);
            }
        }
        expect(painted).toBe(true);
        clearHostSim(state);
    });

    it('throws when AI difficulty is missing', () => {
        const players: Player[] = [
            human(0, 'A', '#51B8FF'),
            ai(1, 'CPU', '#FF6B6B', 'easy')
        ];
        const state = createInitialState('ai-diff', players, { matchMinutes: 1 });
        delete state.players[1]!.difficulty;
        state.phase = 'playing';
        const sim = ensureHostSim(state);
        expect(() => processSplashAI(state, sim)).toThrow(/missing difficulty/);
        clearHostSim(state);
    });

    it('hard cycles catch lip onto a non-nearest rival', () => {
        Object.assign(DIFFICULTY.hard, {
            paintChance: 1,
            destroyChance: 0,
            rampJitter: 0
        });

        const players: Player[] = [
            ai(0, 'HardCPU', '#51B8FF', 'hard'),
            human(1, 'B', '#FF6B6B'),
            human(2, 'C', '#7CFF6B')
        ];
        const state = createInitialState('ai-cycle', players, { matchMinutes: 1 });
        state.phase = 'playing';
        state.rngState = 1;
        // With rampPhase 0: tick 40 → rivals[1] (far seat), not nearest.
        state.tick = 40;
        const sim = ensureHostSim(state);
        const n = sim.params.n;
        const myHole = sim.holeCenters[0]!;
        const nearest = sim.holeCenters[1]!;
        const far = sim.holeCenters[2]!;
        expect(Math.abs(nearest - myHole)).toBeLessThan(Math.abs(far - myHole));

        processSplashAI(state, sim);

        const topY = n - SPLASH_CONSTANTS.TOP_GUTTER_CELLS - 3;
        let farLip = false;
        let nearestLip = false;
        for (let dx = -4; dx <= 4; dx++) {
            const farIdx = cellIndex(far + dx, topY, n);
            const nearIdx = cellIndex(nearest + dx, topY, n);
            if (sim.occupancy[farIdx]) farLip = true;
            if (sim.occupancy[nearIdx]) nearestLip = true;
        }
        expect(farLip).toBe(true);
        expect(nearestLip).toBe(false);
        clearHostSim(state);
    });

    it('hard sealed ramp fills a continuous spine without large gaps', () => {
        Object.assign(DIFFICULTY.hard, {
            paintChance: 1,
            destroyChance: 0,
            rampJitter: 0,
            cycleRivalTargets: false,
            cellsPerTick: 20
        });

        const players: Player[] = [
            ai(0, 'HardCPU', '#51B8FF', 'hard'),
            human(1, 'B', '#FF6B6B')
        ];
        const state = createInitialState('ai-sealed-ramp', players, { matchMinutes: 1 });
        state.phase = 'playing';
        state.rngState = 1;
        const sim = ensureHostSim(state);
        const n = sim.params.n;
        const myHole = sim.holeCenters[0]!;
        const fromX = sim.holeCenters[1]!;
        const topY = n - SPLASH_CONSTANTS.TOP_GUTTER_CELLS - 3;
        const bottomY = 4;
        const rampLen = Math.max(1, topY - bottomY);

        for (let t = 0; t < 40; t++) {
            state.tick = t;
            const seat = state.seats.find(s => s.slotIndex === 0)!;
            seat.power = SPLASH_CONSTANTS.POWER_MAX;
            processSplashAI(state, sim);
        }

        let spineSolid = 0;
        let spinePaintable = 0;
        let maxGap = 0;
        let gap = 0;
        for (let j = topY; j >= bottomY; j--) {
            const frac = (topY - j) / rampLen;
            const i = Math.round(fromX + (myHole - fromX) * frac);
            if (!canPaintSplashCell(i, j, sim.holeCenters, n)) continue;
            spinePaintable++;
            if (isSolid(sim.occupancy[cellIndex(i, j, n)]!)) {
                spineSolid++;
                gap = 0;
            } else {
                gap++;
                if (gap > maxGap) maxGap = gap;
            }
        }
        expect(spinePaintable).toBeGreaterThan(20);
        expect(spineSolid / spinePaintable).toBeGreaterThan(0.85);
        expect(maxGap).toBeLessThanOrEqual(2);
        clearHostSim(state);
    });

    it('hard destroy clears occupancy on the divert corridor', () => {
        Object.assign(DIFFICULTY.hard, {
            paintChance: 1,
            destroyChance: 1,
            rampJitter: 0
        });

        const players: Player[] = [
            ai(0, 'HardCPU', '#51B8FF', 'hard'),
            human(1, 'B', '#FF6B6B'),
            human(2, 'C', '#7CFF6B')
        ];
        const state = createInitialState('ai-corridor', players, { matchMinutes: 1 });
        state.phase = 'playing';
        state.rngState = 42;
        state.tick = 0;
        const sim = ensureHostSim(state);
        const n = sim.params.n;
        const myHole = sim.holeCenters[0]!;
        // tick 0 + phase 0 → rivals[0] = color 1
        const fromX = sim.holeCenters[1]!;
        const topY = n - SPLASH_CONSTANTS.TOP_GUTTER_CELLS - 3;
        const rampLen = Math.max(1, topY - 4);
        const midJ = Math.floor(n * 0.4);
        const frac = (topY - midJ) / rampLen;
        const midI = Math.round(fromX + (myHole - fromX) * frac);
        expect(canPaintSplashCell(midI, midJ, sim.holeCenters, n)).toBe(true);
        const planted = cellIndex(midI, midJ, n);
        // Foreign owner (human color 1 → builder id 2). Mid-corridor cell is also on the
        // own-stream diagonal, so hard may clear it via defend-first or corridor erase.
        sim.occupancy[planted] = 2;

        let cleared = false;
        for (let seed = 1; seed <= 80 && !cleared; seed++) {
            sim.occupancy[planted] = 2;
            state.rngState = seed;
            const seat = state.seats.find(s => s.slotIndex === 0)!;
            seat.power = SPLASH_CONSTANTS.POWER_MAX;
            processSplashAI(state, sim);
            if (sim.occupancy[planted] === 0) cleared = true;
        }
        expect(cleared).toBe(true);
        clearHostSim(state);
    });

    it('hard clears foreign lip under its own spigot', () => {
        Object.assign(DIFFICULTY.hard, {
            paintChance: 1,
            destroyChance: 0,
            rampJitter: 0
        });

        const players: Player[] = [
            ai(0, 'HardCPU', '#51B8FF', 'hard'),
            human(1, 'B', '#FF6B6B')
        ];
        const state = createInitialState('ai-defend-lip', players, { matchMinutes: 1 });
        state.phase = 'playing';
        state.rngState = 1;
        state.tick = 0;
        const sim = ensureHostSim(state);
        const n = sim.params.n;
        const myHole = sim.holeCenters[0]!;
        const topY = n - SPLASH_CONSTANTS.TOP_GUTTER_CELLS - 3;
        const planted = cellIndex(myHole, topY, n);
        expect(canPaintSplashCell(myHole, topY, sim.holeCenters, n)).toBe(true);
        sim.occupancy[planted] = 2; // human builder

        const seat = state.seats.find(s => s.slotIndex === 0)!;
        seat.power = SPLASH_CONSTANTS.POWER_MAX;
        processSplashAI(state, sim);

        expect(sim.occupancy[planted]).toBe(0);
        expect(seat.paintIndicator.active).toBe(true);
        expect(seat.paintIndicator.mode).toBe('destroy');
        clearHostSim(state);
    });

    it('hard steals when own stream band is clean', () => {
        Object.assign(DIFFICULTY.hard, {
            paintChance: 1,
            destroyChance: 0,
            rampJitter: 0,
            cycleRivalTargets: false
        });

        const players: Player[] = [
            ai(0, 'HardCPU', '#51B8FF', 'hard'),
            human(1, 'B', '#FF6B6B'),
            human(2, 'C', '#7CFF6B')
        ];
        const state = createInitialState('ai-steal-clean', players, { matchMinutes: 1 });
        state.phase = 'playing';
        state.rngState = 1;
        state.tick = 0;
        const sim = ensureHostSim(state);
        const n = sim.params.n;
        const nearest = sim.holeCenters[1]!;

        processSplashAI(state, sim);

        const topY = n - SPLASH_CONSTANTS.TOP_GUTTER_CELLS - 3;
        let nearLip = false;
        for (let dx = -4; dx <= 4; dx++) {
            if (sim.occupancy[cellIndex(nearest + dx, topY, n)]) nearLip = true;
        }
        expect(nearLip).toBe(true);
        clearHostSim(state);
    });

    it('destroying foreign walls does not start rebuild cooldown', () => {
        Object.assign(DIFFICULTY.hard, {
            paintChance: 1,
            destroyChance: 0,
            rampJitter: 0,
            cycleRivalTargets: false,
            rebuildCooldownTicks: 8
        });

        const players: Player[] = [
            ai(0, 'HardCPU', '#51B8FF', 'hard'),
            human(1, 'B', '#FF6B6B')
        ];
        const state = createInitialState('ai-no-self-pause', players, { matchMinutes: 1 });
        state.phase = 'playing';
        state.rngState = 1;
        state.tick = 0;
        const sim = ensureHostSim(state);
        const n = sim.params.n;
        const myHole = sim.holeCenters[0]!;
        const rival = sim.holeCenters[1]!;
        const topY = n - SPLASH_CONSTANTS.TOP_GUTTER_CELLS - 3;
        const threat = cellIndex(myHole, topY, n);
        sim.occupancy[threat] = 2;

        const seat = state.seats.find(s => s.slotIndex === 0)!;
        seat.power = SPLASH_CONSTANTS.POWER_MAX;
        processSplashAI(state, sim);
        expect(sim.occupancy[threat]).toBe(0);

        // Next tick must still paint (steal), not sit in rebuild cooldown from the erase.
        state.tick = 1;
        seat.power = SPLASH_CONSTANTS.POWER_MAX;
        processSplashAI(state, sim);

        let rivalLip = false;
        for (let dx = -4; dx <= 4; dx++) {
            if (sim.occupancy[cellIndex(rival + dx, topY, n)]) rivalLip = true;
        }
        expect(rivalLip).toBe(true);
        clearHostSim(state);
    });

    it('medium does not clear foreign walls under its own spigot', () => {
        Object.assign(DIFFICULTY.medium, {
            paintChance: 1,
            destroyChance: 0,
            rampJitter: 0
        });

        const players: Player[] = [
            ai(0, 'MedCPU', '#51B8FF', 'medium'),
            human(1, 'B', '#FF6B6B')
        ];
        const state = createInitialState('ai-medium-no-defend', players, { matchMinutes: 1 });
        state.phase = 'playing';
        state.rngState = 1;
        state.tick = 0;
        const sim = ensureHostSim(state);
        const n = sim.params.n;
        const myHole = sim.holeCenters[0]!;
        const topY = n - SPLASH_CONSTANTS.TOP_GUTTER_CELLS - 3;
        const planted = cellIndex(myHole, topY, n);
        sim.occupancy[planted] = 2;

        processSplashAI(state, sim);

        expect(sim.occupancy[planted]).toBe(2);
        clearHostSim(state);
    });

    it('medium builds catch lip under the nearest rival only', () => {
        Object.assign(DIFFICULTY.medium, {
            paintChance: 1,
            destroyChance: 0,
            rampJitter: 0
        });

        const players: Player[] = [
            ai(0, 'MedCPU', '#51B8FF', 'medium'),
            human(1, 'B', '#FF6B6B'),
            human(2, 'C', '#7CFF6B')
        ];
        const state = createInitialState('ai-medium-lip', players, { matchMinutes: 1 });
        state.phase = 'playing';
        state.rngState = 1;
        state.tick = 40; // would be far rival if cycling; medium must stay nearest
        const sim = ensureHostSim(state);
        const n = sim.params.n;
        const nearest = sim.holeCenters[1]!;
        const far = sim.holeCenters[2]!;

        processSplashAI(state, sim);

        const topY = n - SPLASH_CONSTANTS.TOP_GUTTER_CELLS - 3;
        let nearLip = false;
        let farLip = false;
        for (let dx = -2; dx <= 2; dx++) {
            if (sim.occupancy[cellIndex(nearest + dx, topY, n)]) nearLip = true;
            if (sim.occupancy[cellIndex(far + dx, topY, n)]) farLip = true;
        }
        expect(nearLip).toBe(true);
        expect(farLip).toBe(false);
        clearHostSim(state);
    });
});
