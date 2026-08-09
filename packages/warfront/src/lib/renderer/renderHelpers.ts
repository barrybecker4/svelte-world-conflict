import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { normalizeArenaWalkable } from '$lib/game/maps/normalizeArena';
import { isBuilderOnSite } from '$lib/game/simulation/units/buildSite';

export interface Point2 {
    x: number;
    y: number;
}

/** Shortest-path angle interpolation (handles ±π wrap). */
export function lerpAngle(a: number, b: number, t: number): number {
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
}

/** FNV-1a 32-bit hash — deterministic cosmetic seeds only. */
export function hashString(s: string): number {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

export function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

/** Blueprint fade: invisible-ish at 0, full opacity at complete. */
export function underConstructionAlpha(buildProgress: number): number {
    if (buildProgress >= 1) return 1;
    if (buildProgress <= 0) return 0.35;
    return 0.35 + buildProgress * 0.5;
}

export interface ProjectileFlightPose {
    progress: number;
    x: number;
    y: number;
    flightDist: number;
    arcHeight: number;
}

/** Interpolated ballistic pose between simulation ticks. */
export function projectileFlightPose(
    startX: number,
    startY: number,
    targetX: number,
    targetY: number,
    ticksElapsed: number,
    ticksTotal: number,
    tickFrac: number
): ProjectileFlightPose {
    if (ticksTotal <= 0) {
        throw new Error(`projectileFlightPose: ticksTotal must be > 0 (got ${ticksTotal})`);
    }
    const progress = Math.min(1, (ticksElapsed + tickFrac) / ticksTotal);
    const x = lerp(startX, targetX, progress);
    const y = lerp(startY, targetY, progress);
    const flightDist = Math.hypot(targetX - startX, targetY - startY);
    const arcHeight = Math.sin(progress * Math.PI) * Math.min(140, flightDist * 0.22);
    return { progress, x, y, flightDist, arcHeight };
}

export interface ExplosionVisual {
    life: number;
    radius: number;
    fade: number;
    maxRadius: number;
    totalTicks: number;
}

export function explosionVisual(
    size: 'small' | 'medium' | 'large',
    ticksRemaining: number
): ExplosionVisual {
    const maxRadius = size === 'large' ? 80 : size === 'medium' ? 48 : 34;
    const totalTicks = size === 'large' ? 30 : 10;
    const life = 1 - ticksRemaining / totalTicks;
    const radius = maxRadius * (0.28 + life * 0.72);
    const fade = Math.max(0, 1 - life);
    return { life, radius, fade, maxRadius, totalTicks };
}

/**
 * On-site engineer → structure/unit links (same gate as build power / build hum):
 * active build|assist order, path cleared, target still exists.
 */
export function collectBuildBeamLinks(state: WarfrontState): Array<{
    unitId: string;
    structureId: string;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
}> {
    const links: Array<{
        unitId: string;
        structureId: string;
        fromX: number;
        fromY: number;
        toX: number;
        toY: number;
    }> = [];
    for (const id of Object.keys(state.units)) {
        const unit = state.units[id]!;
        const order = unit.orders[0];
        if (!order || (order.kind !== 'build' && order.kind !== 'assist') || !order.targetId) continue;
        if (unit.path !== null) continue;
        const target = state.structures[order.targetId] ?? state.units[order.targetId];
        if (!target || !isBuilderOnSite(unit, target)) continue;
        links.push({
            unitId: id,
            structureId: target.id,
            fromX: unit.x,
            fromY: unit.y,
            toX: target.x,
            toY: target.y
        });
    }
    return links;
}

/** Deterministic jagged bolt polyline for lightning tracers. */
export function lightningBoltPoints(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    seed: number,
    wobbleScale: number,
    segments = 6
): Point2[] {
    const dx = toX - fromX;
    const dy = toY - fromY;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const points: Point2[] = [{ x: fromX, y: fromY }];
    for (let i = 1; i < segments; i++) {
        const tSeg = i / segments;
        const wobble = (((seed >> (i * 3)) & 7) - 3.5) * wobbleScale;
        points.push({
            x: fromX + dx * tSeg + nx * wobble,
            y: fromY + dy * tSeg + ny * wobble
        });
    }
    points.push({ x: toX, y: toY });
    return points;
}

export interface BlockedRun {
    col: number;
    row: number;
    widthCells: number;
}

/**
 * Walkability for terrain paint: natural obstacles only.
 * Structure footprints stay blocked for pathfinding but must not draw as rock/lava tiles.
 */
export function terrainObstacleWalkable(state: WarfrontState): Uint8Array {
    const live = normalizeArenaWalkable(state.arena);
    const visual = new Uint8Array(live);
    for (const id of Object.keys(state.structures)) {
        for (const idx of state.structures[id]!.blockedCells) {
            if (idx >= 0 && idx < visual.length) visual[idx] = 1;
        }
    }
    return visual;
}

/** Horizontal run-length encode of blocked (0) walkability cells. */
export function blockedCellRuns(
    walkable: ArrayLike<number>,
    cols: number,
    rows: number
): BlockedRun[] {
    const runs: BlockedRun[] = [];
    for (let row = 0; row < rows; row++) {
        let runStart = -1;
        for (let col = 0; col <= cols; col++) {
            const isBlocked = col < cols && walkable[row * cols + col] === 0;
            if (isBlocked && runStart < 0) runStart = col;
            if (!isBlocked && runStart >= 0) {
                runs.push({ col: runStart, row, widthCells: col - runStart });
                runStart = -1;
            }
        }
    }
    return runs;
}

/** Horizontal run-length encode of water (1) cells. */
export function waterCellRuns(water: ArrayLike<number>, cols: number, rows: number): BlockedRun[] {
    const runs: BlockedRun[] = [];
    for (let row = 0; row < rows; row++) {
        let runStart = -1;
        for (let col = 0; col <= cols; col++) {
            const isWater = col < cols && water[row * cols + col] === 1;
            if (isWater && runStart < 0) runStart = col;
            if (!isWater && runStart >= 0) {
                runs.push({ col: runStart, row, widthCells: col - runStart });
                runStart = -1;
            }
        }
    }
    return runs;
}
