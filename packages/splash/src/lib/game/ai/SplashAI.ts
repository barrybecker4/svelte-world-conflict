import type { SplashState } from '$lib/game/entities/gameTypes';
import type { SplashSim } from '$lib/mpm/SplashSim';
import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import { applyPaintToSim } from '$lib/game/simulation/simHost';
import { canPaintSplashCell } from '$lib/game/simulation/paintOccupancy';
import { cellIndex } from '$lib/mpm/occupancy';
import { nextStateRandom } from '$lib/game/ai/stateRng';
import { DIFFICULTY } from '$lib/game/ai/aiDifficultyConfig';

/** Tracks per-seat rebuild state: cooldown, occupancy trend, and ramp variation seed. */
const rebuildState = new Map<
    string,
    { cooldownUntil: number; lastOccupancy: number; rampOffset: number; rampPhase: number }
>();

function seatKey(gameId: string, slotIndex: number): string {
    return `${gameId}:${slotIndex}`;
}

export function colorIndexForSlot(state: SplashState, slotIndex: number): number {
    const idx = state.players.findIndex(p => p.slotIndex === slotIndex);
    if (idx < 0) {
        throw new Error(`No player for slotIndex ${slotIndex}`);
    }
    return idx;
}

function pushIfPaintable(
    cells: number[],
    i: number,
    j: number,
    holeCenters: readonly number[]
): void {
    const n = SPLASH_CONSTANTS.GRID_N;
    if (canPaintSplashCell(i, j, holeCenters)) {
        cells.push(cellIndex(i, j, n));
    }
}

export function processSplashAI(state: SplashState, sim: SplashSim): void {
    const totalOccupancy = sim.occupancy.reduce((s, v) => s + v, 0);

    for (const player of state.players) {
        if (!player.isAI || state.phase !== 'playing') continue;
        if (!player.difficulty) {
            throw new Error(`AI seat ${player.slotIndex} missing difficulty`);
        }
        const cfg = DIFFICULTY[player.difficulty];
        if (!cfg) {
            throw new Error(`Unknown AI difficulty: ${player.difficulty}`);
        }

        const seat = state.seats.find(s => s.slotIndex === player.slotIndex);
        const key = seatKey(state.gameId, player.slotIndex);
        let rs = rebuildState.get(key);
        if (!rs) {
            rs = { cooldownUntil: 0, lastOccupancy: totalOccupancy, rampOffset: 0, rampPhase: 0 };
            rebuildState.set(key, rs);
        }

        // Detect occupancy drop (player destroyed AI cells) → start cooldown + pick new ramp jitter.
        if (totalOccupancy < rs.lastOccupancy && cfg.rebuildCooldownTicks > 0) {
            rs.cooldownUntil = state.tick + cfg.rebuildCooldownTicks;
            rs.rampOffset = Math.round((nextStateRandom(state) * 2 - 1) * cfg.rampJitter);
            rs.rampPhase = Math.floor(nextStateRandom(state) * 1024);
        }
        rs.lastOccupancy = totalOccupancy;

        // During cooldown, hide the indicator and skip painting.
        if (state.tick < rs.cooldownUntil) {
            if (seat?.paintIndicator) seat.paintIndicator.active = false;
            continue;
        }

        const r = nextStateRandom(state);
        if (r > cfg.paintChance) {
            // Not painting this tick — hide indicator so clients don't freeze it in place.
            if (seat?.paintIndicator) {
                seat.paintIndicator.active = false;
            }
            continue;
        }

        // Pick a fresh ramp offset each full cycle so the path feels varied.
        if (cfg.rampJitter > 0 && state.tick % 40 === 0) {
            rs.rampOffset = Math.round((nextStateRandom(state) * 2 - 1) * cfg.rampJitter);
            rs.rampPhase = Math.floor(nextStateRandom(state) * 1024);
        }

        const destroy = nextStateRandom(state) < cfg.destroyChance;
        if (destroy && cfg.preferSteal) {
            eraseTowardStolen(state, sim, player.slotIndex, cfg.cellsPerTick);
        } else if (cfg.preferSteal) {
            buildDiagonalSteal(
                state,
                sim,
                player.slotIndex,
                cfg.cellsPerTick,
                rs.rampOffset,
                rs.rampPhase
            );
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
    const color = colorIndexForSlot(state, slotIndex);
    const cx = sim.holeCenters[color];
    if (cx === undefined) {
        throw new Error(`Missing hole center for color ${color}`);
    }
    const cells: number[] = [];
    const midY = Math.floor(n * 0.45);
    for (let k = 0; k < cellsPerTick; k++) {
        const j = midY + k;
        const i = cx + (k % 2 === 0 ? -1 : 1);
        pushIfPaintable(cells, i, j, sim.holeCenters);
    }
    applyPaintToSim(state, sim, slotIndex, 'build', cells);
}

function buildDiagonalSteal(
    state: SplashState,
    sim: SplashSim,
    slotIndex: number,
    cellsPerTick: number,
    rampOffset = 0,
    rampPhase = 0
): void {
    const n = SPLASH_CONSTANTS.GRID_N;
    const color = colorIndexForSlot(state, slotIndex);
    const myHole = sim.holeCenters[color];
    if (myHole === undefined) {
        throw new Error(`Missing hole center for color ${color}`);
    }
    let targetSpigot = 0;
    let best = Infinity;
    for (let c = 0; c < sim.holeCenters.length; c++) {
        if (c === color) continue;
        const center = sim.holeCenters[c];
        if (center === undefined) continue;
        const d = Math.abs(center - myHole);
        if (d < best) {
            best = d;
            targetSpigot = c;
        }
    }
    const fromX = sim.holeCenters[targetSpigot];
    if (fromX === undefined) {
        throw new Error(`Missing hole center for target ${targetSpigot}`);
    }
    const cells: number[] = [];
    const seen = new Set<number>();
    const topY = n - SPLASH_CONSTANTS.TOP_GUTTER_CELLS - 3;
    const bottomY = 4;
    const rampLen = Math.max(1, topY - bottomY);
    const rampSide = Math.sign(myHole - fromX) || 1;
    // Never shift the catch point toward our own stream side (prevents self-sabotage).
    const safeRampOffset = rampSide > 0 ? Math.min(0, rampOffset) : Math.max(0, rampOffset);
    const pushUnique = (i: number, j: number): void => {
        if (!canPaintSplashCell(i, j, sim.holeCenters)) return;
        const idx = cellIndex(i, j, n);
        if (seen.has(idx)) return;
        seen.add(idx);
        cells.push(idx);
    };

    // Build a wider catch lip under the target spigot so the stream is intercepted.
    for (let dx = -2; dx <= 2; dx++) {
        pushUnique(fromX + dx + safeRampOffset, topY);
    }
    for (let dx = -1; dx <= 1; dx++) {
        pushUnique(fromX + dx + safeRampOffset, topY - 1);
    }

    for (let k = 0; k < cellsPerTick; k++) {
        const t = (state.tick + rampPhase + k) % rampLen;
        const j = topY - t;
        // fromX (opponent spigot) is at the top; myHole is at the bottom
        const frac = (topY - j) / rampLen;
        const i = Math.round(fromX + safeRampOffset * (1 - frac) + (myHole - fromX) * frac);
        // Two-cell-wide diagonal increases interception and carries flow toward our hole.
        pushUnique(i, j);
        pushUnique(i - rampSide, j);
        if (k % 2 === 0) {
            pushUnique(i, j - 1);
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
    const color = colorIndexForSlot(state, slotIndex);
    const myHole = sim.holeCenters[color];
    if (myHole === undefined) {
        throw new Error(`Missing hole center for color ${color}`);
    }
    const cells: number[] = [];
    for (let k = 0; k < cellsPerTick * 4 && cells.length < cellsPerTick; k++) {
        const i = myHole + Math.floor(nextStateRandom(state) * 10) - 5;
        const j = 4 + Math.floor(nextStateRandom(state) * (n / 2));
        if (
            canPaintSplashCell(i, j, sim.holeCenters) &&
            sim.occupancy[cellIndex(i, j, n)] === 1
        ) {
            cells.push(cellIndex(i, j, n));
        }
    }
    applyPaintToSim(state, sim, slotIndex, 'destroy', cells);
}
