import type { SplashState } from '$lib/game/entities/gameTypes';
import type { SplashSim } from '$lib/mpm/SplashSim';
import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import { applyPaintToSim } from '$lib/game/simulation/simHost';
import { canPaintCell, cellIndex } from '$lib/mpm/occupancy';
import { nextStateRandom } from '$lib/game/ai/stateRng';
import { DIFFICULTY } from '$lib/game/ai/aiDifficultyConfig';

export type { AiDifficultyConfig } from '$lib/game/ai/aiDifficultyConfig';


export function processSplashAI(state: SplashState, sim: SplashSim): void {
    for (const player of state.players) {
        if (!player.isAI || state.phase !== 'playing') continue;
        const diff = player.difficulty ?? 'medium';
        const cfg = DIFFICULTY[diff];
        const r = nextStateRandom(state);
        if (r > cfg.paintChance) continue;

        const destroy = nextStateRandom(state) < cfg.destroyChance;
        if (destroy && cfg.preferSteal) {
            eraseTowardStolen(state, sim, player.slotIndex, cfg.cellsPerTick);
        } else if (cfg.preferSteal) {
            buildDiagonalSteal(state, sim, player.slotIndex, cfg.cellsPerTick);
        } else {
            defendColumn(state, sim, player.slotIndex, cfg.cellsPerTick);
        }
    }
}

function defendColumn(
    state: SplashState,
    sim: SplashSim,
    slotIndex: number,
    cellsPerTick: number
): void {
    const n = SPLASH_CONSTANTS.GRID_N;
    const cx = sim.holeCenters[slotIndex] ?? Math.floor(n / 2);
    const cells: number[] = [];
    const midY = Math.floor(n * 0.45);
    for (let k = 0; k < cellsPerTick; k++) {
        const j = midY + k;
        const i = cx + (k % 2 === 0 ? -1 : 1);
        if (
            canPaintCell(
                i,
                j,
                n,
                SPLASH_CONSTANTS.GUTTER_CELLS,
                sim.holeCenters,
                SPLASH_CONSTANTS.HOLE_RADIUS_CELLS,
                SPLASH_CONSTANTS.SPIGOT_HALF_WIDTH_CELLS,
                SPLASH_CONSTANTS.TOP_GUTTER_CELLS
            )
        ) {
            cells.push(cellIndex(i, j, n));
        }
    }
    applyPaintToSim(state, sim, slotIndex, 'build', cells);
}

function buildDiagonalSteal(
    state: SplashState,
    sim: SplashSim,
    slotIndex: number,
    cellsPerTick: number
): void {
    const n = SPLASH_CONSTANTS.GRID_N;
    const myHole = sim.holeCenters[slotIndex] ?? Math.floor(n / 2);
    // Divert nearest other spigot toward our hole
    let targetSpigot = 0;
    let best = Infinity;
    for (let c = 0; c < sim.holeCenters.length; c++) {
        if (c === slotIndex) continue;
        const d = Math.abs(sim.holeCenters[c]! - myHole);
        if (d < best) {
            best = d;
            targetSpigot = c;
        }
    }
    const fromX = sim.holeCenters[targetSpigot]!;
    const cells: number[] = [];
    const startY = n - SPLASH_CONSTANTS.TOP_GUTTER_CELLS - 3;
    for (let k = 0; k < cellsPerTick; k++) {
        const t = (state.tick + k) % Math.max(1, startY - 4);
        const j = startY - t;
        const i = Math.round(fromX + ((myHole - fromX) * (startY - j)) / Math.max(1, startY - 4));
        if (
            canPaintCell(
                i,
                j,
                n,
                SPLASH_CONSTANTS.GUTTER_CELLS,
                sim.holeCenters,
                SPLASH_CONSTANTS.HOLE_RADIUS_CELLS,
                SPLASH_CONSTANTS.SPIGOT_HALF_WIDTH_CELLS,
                SPLASH_CONSTANTS.TOP_GUTTER_CELLS
            )
        ) {
            cells.push(cellIndex(i, j, n));
        }
    }
    applyPaintToSim(state, sim, slotIndex, 'build', cells);
}

function eraseTowardStolen(
    state: SplashState,
    sim: SplashSim,
    slotIndex: number,
    cellsPerTick: number
): void {
    const n = SPLASH_CONSTANTS.GRID_N;
    const myHole = sim.holeCenters[slotIndex] ?? Math.floor(n / 2);
    const cells: number[] = [];
    // Erase near our hole approaches that look like opponent walls
    for (let k = 0; k < cellsPerTick * 4 && cells.length < cellsPerTick; k++) {
        const i = myHole + Math.floor(nextStateRandom(state) * 10) - 5;
        const j = 4 + Math.floor(nextStateRandom(state) * (n / 2));
        if (
            canPaintCell(
                i,
                j,
                n,
                SPLASH_CONSTANTS.GUTTER_CELLS,
                sim.holeCenters,
                SPLASH_CONSTANTS.HOLE_RADIUS_CELLS,
                SPLASH_CONSTANTS.SPIGOT_HALF_WIDTH_CELLS,
                SPLASH_CONSTANTS.TOP_GUTTER_CELLS
            ) &&
            sim.occupancy[cellIndex(i, j, n)] === 1
        ) {
            cells.push(cellIndex(i, j, n));
        }
    }
    applyPaintToSim(state, sim, slotIndex, 'destroy', cells);
}
