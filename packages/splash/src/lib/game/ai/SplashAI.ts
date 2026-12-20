import type { SplashState } from '#lib/game/entities/gameTypes.js';
import type { SplashSim } from '#lib/mpm/SplashSim.js';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { applyOccupancyPaint, canPaintSplashCell } from '#lib/game/simulation/paintOccupancy.js';
import { cellIndex, isSolid } from '#lib/mpm/occupancy/index.js';
import { nextStateRandom } from '#lib/game/ai/stateRng.js';
import { DIFFICULTY, type AiDifficultyConfig } from '#lib/game/ai/aiDifficultyConfig.js';

/** Tracks per-seat rebuild state: cooldown, own-wall count, and ramp variation seed. */
const rebuildState = new Map<
    string,
    { cooldownUntil: number; lastOwnOccupancy: number; rampOffset: number; rampPhase: number }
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

function countOwnOccupancy(sim: SplashSim, builderId: number): number {
    let n = 0;
    for (let i = 0; i < sim.occupancy.length; i++) {
        if (sim.occupancy[i] === builderId) n++;
    }
    return n;
}

function pushIfPaintable(
    cells: number[],
    i: number,
    j: number,
    holeCenters: readonly number[],
    gridN: number
): void {
    if (canPaintSplashCell(i, j, holeCenters, gridN)) {
        cells.push(cellIndex(i, j, gridN));
    }
}

/** Pick which rival hole to intercept: nearest-by-X, or cycle all rivals by tick. */
export function selectStealTarget(
    holeCenters: readonly number[],
    myColor: number,
    myHole: number,
    cycleRivalTargets: boolean,
    tick: number,
    rampPhase: number
): number {
    const rivals: number[] = [];
    for (let c = 0; c < holeCenters.length; c++) {
        if (c === myColor) continue;
        if (holeCenters[c] === undefined) continue;
        rivals.push(c);
    }
    if (rivals.length === 0) {
        throw new Error('No rival holes to steal from');
    }
    if (cycleRivalTargets) {
        const idx = Math.floor((tick + rampPhase) / 40) % rivals.length;
        return rivals[idx]!;
    }
    let targetSpigot = rivals[0]!;
    let best = Infinity;
    for (const c of rivals) {
        const center = holeCenters[c]!;
        const d = Math.abs(center - myHole);
        if (d < best) {
            best = d;
            targetSpigot = c;
        }
    }
    return targetSpigot;
}

function rampBand(n: number): { topY: number; bottomY: number; rampLen: number } {
    const topY = n - SPLASH_CONSTANTS.TOP_GUTTER_CELLS - 3;
    const bottomY = 4;
    return { topY, bottomY, rampLen: Math.max(1, topY - bottomY) };
}

/** Collect foreign-owned solid cells that threaten diverting the AI's own stream. */
function collectOwnStreamThreats(
    sim: SplashSim,
    myColor: number,
    myHole: number,
    halfWidth: number
): number[] {
    const n = sim.params.n;
    const myBuilderId = myColor + 1;
    const { topY, rampLen } = rampBand(n);
    const midLo = Math.floor(n * 0.25);
    const midHi = Math.floor(n * 0.7);
    const bandHalf = halfWidth + 2;
    const seen = new Set<number>();
    const threats: number[] = [];

    const pushThreat = (i: number, j: number): void => {
        if (!canPaintSplashCell(i, j, sim.holeCenters, n)) return;
        const idx = cellIndex(i, j, n);
        if (seen.has(idx)) return;
        const owner = sim.occupancy[idx]!;
        if (owner === 0 || owner === myBuilderId) return;
        seen.add(idx);
        threats.push(idx);
    };

    // Prefer catch-lip row under own spigot, then work downward.
    for (let j = topY; j >= midLo; j--) {
        for (let dx = -bandHalf; dx <= bandHalf; dx++) {
            pushThreat(myHole + dx, j);
        }
    }

    // Short diagonal toward nearest rival (divert corridor originating at own spigot).
    const nearestRival = selectStealTarget(sim.holeCenters, myColor, myHole, false, 0, 0);
    const rivalX = sim.holeCenters[nearestRival];
    if (rivalX !== undefined) {
        for (let t = 0; t < rampLen; t++) {
            const j = topY - t;
            if (j < midLo || j > midHi) continue;
            const frac = (topY - j) / rampLen;
            const i = Math.round(myHole + (rivalX - myHole) * frac);
            for (let di = -2; di <= 2; di++) {
                pushThreat(i + di, j);
            }
        }
    }

    return threats;
}

export function hasOwnStreamThreat(
    sim: SplashSim,
    myColor: number,
    myHole: number,
    halfWidth: number
): boolean {
    return collectOwnStreamThreats(sim, myColor, myHole, halfWidth).length > 0;
}

function eraseOwnStreamThreat(
    state: SplashState,
    sim: SplashSim,
    slotIndex: number,
    cfg: AiDifficultyConfig
): void {
    const color = colorIndexForSlot(state, slotIndex);
    const myHole = sim.holeCenters[color];
    if (myHole === undefined) {
        throw new Error(`Missing hole center for color ${color}`);
    }
    const threats = collectOwnStreamThreats(sim, color, myHole, cfg.catchLipHalfWidth);
    const cells = threats.slice(0, cfg.cellsPerTick);
    applyOccupancyPaint(state, sim.occupancy, sim.holeCenters, slotIndex, 'destroy', cells);
}

export function processSplashAI(state: SplashState, sim: SplashSim): void {
    for (const player of state.players) {
        if (!player.isAI || state.phase !== 'playing') continue;
        const runtime = state.seats.find(s => s.slotIndex === player.slotIndex);
        if (runtime?.active === false) continue;
        if (!player.difficulty) {
            throw new Error(`AI seat ${player.slotIndex} missing difficulty`);
        }
        const cfg = DIFFICULTY[player.difficulty];
        if (!cfg) {
            throw new Error(`Unknown AI difficulty: ${player.difficulty}`);
        }

        const color = colorIndexForSlot(state, player.slotIndex);
        const builderId = color + 1;
        const ownOccupancy = countOwnOccupancy(sim, builderId);

        const seat = state.seats.find(s => s.slotIndex === player.slotIndex);
        const key = seatKey(state.gameId, player.slotIndex);
        let rs = rebuildState.get(key);
        if (!rs) {
            rs = { cooldownUntil: 0, lastOwnOccupancy: ownOccupancy, rampOffset: 0, rampPhase: 0 };
            rebuildState.set(key, rs);
        }

        // Only pause when the AI's own walls were erased — not when anyone destroys anything.
        if (ownOccupancy < rs.lastOwnOccupancy && cfg.rebuildCooldownTicks > 0) {
            rs.cooldownUntil = state.tick + cfg.rebuildCooldownTicks;
            rs.rampOffset = Math.round((nextStateRandom(state) * 2 - 1) * cfg.rampJitter);
            rs.rampPhase = Math.floor(nextStateRandom(state) * 1024);
        }
        rs.lastOwnOccupancy = ownOccupancy;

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

        if (cfg.defendOwnStream) {
            const myHole = sim.holeCenters[color];
            if (myHole === undefined) {
                throw new Error(`Missing hole center for color ${color}`);
            }
            if (hasOwnStreamThreat(sim, color, myHole, cfg.catchLipHalfWidth)) {
                eraseOwnStreamThreat(state, sim, player.slotIndex, cfg);
                continue;
            }
        }

        const destroy = nextStateRandom(state) < cfg.destroyChance;
        if (destroy && cfg.preferSteal) {
            eraseTowardStolen(state, sim, player.slotIndex, cfg, rs.rampPhase);
        } else if (cfg.preferSteal) {
            buildDiagonalSteal(state, sim, player.slotIndex, cfg, rs.rampOffset, rs.rampPhase);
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
    const n = sim.params.n;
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
        pushIfPaintable(cells, i, j, sim.holeCenters, n);
    }
    applyOccupancyPaint(state, sim.occupancy, sim.holeCenters, slotIndex, 'build', cells);
}

function spineXAt(
    fromX: number,
    myHole: number,
    safeRampOffset: number,
    topY: number,
    rampLen: number,
    j: number
): number {
    const frac = (topY - j) / rampLen;
    return Math.round(fromX + safeRampOffset * (1 - frac) + (myHole - fromX) * frac);
}

/**
 * Hard path: enumerate the full catch lip + sealed diagonal, then paint empty
 * cells top-first so the divert wall stays continuous (no leaky dashed spine).
 */
function buildSealedStealRamp(
    state: SplashState,
    sim: SplashSim,
    slotIndex: number,
    cfg: AiDifficultyConfig,
    fromX: number,
    myHole: number,
    safeRampOffset: number,
    rampSide: number
): void {
    const n = sim.params.n;
    const { topY, bottomY, rampLen } = rampBand(n);
    const ordered: number[] = [];
    const seen = new Set<number>();

    const push = (i: number, j: number): void => {
        if (!canPaintSplashCell(i, j, sim.holeCenters, n)) return;
        const idx = cellIndex(i, j, n);
        if (seen.has(idx)) return;
        seen.add(idx);
        ordered.push(idx);
    };

    const lip = cfg.catchLipHalfWidth;
    for (let dx = -lip; dx <= lip; dx++) {
        push(fromX + dx + safeRampOffset, topY);
    }
    const lip2 = Math.max(0, lip - 1);
    for (let dx = -lip2; dx <= lip2; dx++) {
        push(fromX + dx + safeRampOffset, topY - 1);
    }
    // Third lip row seals overflow over the catch shelf.
    const lip3 = Math.max(0, lip - 2);
    for (let dx = -lip3; dx <= lip3; dx++) {
        push(fromX + dx + safeRampOffset, topY - 2);
    }

    let prevI = spineXAt(fromX, myHole, safeRampOffset, topY, rampLen, topY);
    for (let j = topY; j >= bottomY; j--) {
        const i = spineXAt(fromX, myHole, safeRampOffset, topY, rampLen, j);
        push(i, j);
        for (let w = 1; w <= cfg.rampHalfWidth; w++) {
            push(i - rampSide * w, j);
        }
        // Seal diagonal staircase corners between consecutive spine cells.
        if (i !== prevI) {
            push(i, j + 1);
            push(prevI, j);
        }
        prevI = i;
    }

    const empty: number[] = [];
    for (const idx of ordered) {
        if (!isSolid(sim.occupancy[idx]!)) empty.push(idx);
    }
    applyOccupancyPaint(state, sim.occupancy, sim.holeCenters, slotIndex, 'build', empty.slice(0, cfg.cellsPerTick));
}

function buildDiagonalSteal(
    state: SplashState,
    sim: SplashSim,
    slotIndex: number,
    cfg: AiDifficultyConfig,
    rampOffset = 0,
    rampPhase = 0
): void {
    const n = sim.params.n;
    const color = colorIndexForSlot(state, slotIndex);
    const myHole = sim.holeCenters[color];
    if (myHole === undefined) {
        throw new Error(`Missing hole center for color ${color}`);
    }
    const targetSpigot = selectStealTarget(
        sim.holeCenters,
        color,
        myHole,
        cfg.cycleRivalTargets,
        state.tick,
        rampPhase
    );
    const fromX = sim.holeCenters[targetSpigot];
    if (fromX === undefined) {
        throw new Error(`Missing hole center for target ${targetSpigot}`);
    }
    const { topY, rampLen } = rampBand(n);
    const rampSide = Math.sign(myHole - fromX) || 1;
    // Never shift the catch point toward our own stream side (prevents self-sabotage).
    const safeRampOffset = rampSide > 0 ? Math.min(0, rampOffset) : Math.max(0, rampOffset);

    if (cfg.sealStealRamp) {
        buildSealedStealRamp(
            state,
            sim,
            slotIndex,
            cfg,
            fromX,
            myHole,
            safeRampOffset,
            rampSide
        );
        return;
    }

    const cells: number[] = [];
    const seen = new Set<number>();
    const pushUnique = (i: number, j: number): void => {
        if (!canPaintSplashCell(i, j, sim.holeCenters, n)) return;
        const idx = cellIndex(i, j, n);
        if (seen.has(idx)) return;
        seen.add(idx);
        cells.push(idx);
    };

    const lip = cfg.catchLipHalfWidth;
    for (let dx = -lip; dx <= lip; dx++) {
        pushUnique(fromX + dx + safeRampOffset, topY);
    }
    const lip2 = Math.max(0, lip - 1);
    for (let dx = -lip2; dx <= lip2; dx++) {
        pushUnique(fromX + dx + safeRampOffset, topY - 1);
    }

    for (let k = 0; k < cfg.cellsPerTick; k++) {
        const t = (state.tick + rampPhase + k) % rampLen;
        const j = topY - t;
        const i = spineXAt(fromX, myHole, safeRampOffset, topY, rampLen, j);
        pushUnique(i, j);
        for (let w = 1; w <= cfg.rampHalfWidth; w++) {
            pushUnique(i - rampSide * w, j);
        }
        if (k % 2 === 0) {
            pushUnique(i, j - 1);
        }
    }
    applyOccupancyPaint(state, sim.occupancy, sim.holeCenters, slotIndex, 'build', cells);
}

function eraseTowardStolen(
    state: SplashState,
    sim: SplashSim,
    slotIndex: number,
    cfg: AiDifficultyConfig,
    rampPhase: number
): void {
    const n = sim.params.n;
    const color = colorIndexForSlot(state, slotIndex);
    const myHole = sim.holeCenters[color];
    if (myHole === undefined) {
        throw new Error(`Missing hole center for color ${color}`);
    }
    const cells: number[] = [];

    if (cfg.eraseDivertCorridor) {
        const targetSpigot = selectStealTarget(
            sim.holeCenters,
            color,
            myHole,
            cfg.cycleRivalTargets,
            state.tick,
            rampPhase
        );
        const fromX = sim.holeCenters[targetSpigot];
        if (fromX === undefined) {
            throw new Error(`Missing hole center for target ${targetSpigot}`);
        }
        const { topY, bottomY, rampLen } = rampBand(n);
        const midBiasLo = Math.floor(n * 0.25);
        const midBiasHi = Math.floor(n * 0.65);
        for (let k = 0; k < cfg.cellsPerTick * 6 && cells.length < cfg.cellsPerTick; k++) {
            const t = Math.floor(nextStateRandom(state) * rampLen);
            const j = topY - t;
            if (j < bottomY || j < midBiasLo || j > midBiasHi) continue;
            const frac = (topY - j) / rampLen;
            const i = Math.round(fromX + (myHole - fromX) * frac);
            const di = Math.floor(nextStateRandom(state) * 5) - 2;
            const ii = i + di;
            if (
                canPaintSplashCell(ii, j, sim.holeCenters, n) &&
                sim.occupancy[cellIndex(ii, j, n)] !== 0
            ) {
                cells.push(cellIndex(ii, j, n));
            }
        }
    } else {
        for (let k = 0; k < cfg.cellsPerTick * 4 && cells.length < cfg.cellsPerTick; k++) {
            const i = myHole + Math.floor(nextStateRandom(state) * 10) - 5;
            const j = 4 + Math.floor(nextStateRandom(state) * (n / 2));
            if (
                canPaintSplashCell(i, j, sim.holeCenters, n) &&
                sim.occupancy[cellIndex(i, j, n)] !== 0
            ) {
                cells.push(cellIndex(i, j, n));
            }
        }
    }
    applyOccupancyPaint(state, sim.occupancy, sim.holeCenters, slotIndex, 'destroy', cells);
}
