import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { ArenaState, Mine } from '$lib/game/entities/gameTypes';
import { ARENAS, type ArenaId, type BridgeSpan, type WaterLayout } from '$lib/game/maps/arenaDefs';
import {
    findNearestLand,
    isWorldLand,
    paintCapsule,
    paintCircle,
    paintOrientedRect,
    paintRect
} from '$lib/game/maps/grid';
import { packWalkable } from '$lib/game/maps/walkablePack';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;
const MINE_MIN_SEPARATION = 90;
const SPAWN_CLEAR_RADIUS = 180;
/** Guaranteed mines near each spawn so every player can open with extractors. */
const SPAWN_MINES = 2;
const SPAWN_MINE_DIST = 130;
const RIVER_SEGMENTS = 28;
const ARC_SEGMENTS = 12;

/**
 * Point on a meandering spoke from `innerR` (near hub) out to `outerR` (past the edge).
 */
function spokePoint(
    cx: number,
    cy: number,
    ux: number,
    uy: number,
    r: number,
    innerR: number,
    outerR: number,
    amp: number,
    cycles: number,
    phase: number
): { x: number; y: number; tx: number; ty: number } {
    const span = Math.max(1, outerR - innerR);
    const t = Math.max(0, Math.min(1, (r - innerR) / span));
    // Soften meander near the hub so adjacent ends join cleanly.
    const fade = t < 0.15 ? t / 0.15 : 1;
    const px = -uy;
    const py = ux;
    const offset = Math.sin(t * Math.PI * 2 * cycles + phase) * amp * fade;
    const dOffset =
        Math.cos(t * Math.PI * 2 * cycles + phase) * ((Math.PI * 2 * cycles) / span) * amp * fade;
    const tx = ux + px * dOffset;
    const ty = uy + py * dOffset;
    const tLen = Math.hypot(tx, ty) || 1;
    return {
        x: cx + ux * r + px * offset,
        y: cy + uy * r + py * offset,
        tx: tx / tLen,
        ty: ty / tLen
    };
}

function paintBridgeAt(
    waterGrid: Uint8Array,
    cols: number,
    rows: number,
    at: { x: number; y: number; tx: number; ty: number },
    halfAlong: number,
    halfAcross: number,
    bridges: BridgeSpan[]
): void {
    const flowAngle = Math.atan2(at.ty, at.tx);
    paintOrientedRect(waterGrid, cols, rows, at.x, at.y, halfAlong, halfAcross, flowAngle, 0);
    bridges.push({
        x: at.x,
        y: at.y,
        angle: flowAngle + Math.PI / 2,
        length: halfAcross * 2,
        width: halfAlong * 2
    });
}

/** Shortest signed delta degrees from a to b in (-180, 180]. */
function shortestDegDelta(from: number, to: number): number {
    let d = to - from;
    while (d > 180) d -= 360;
    while (d <= -180) d += 360;
    return d;
}

function paintWaterLayout(
    waterGrid: Uint8Array,
    cols: number,
    rows: number,
    width: number,
    height: number,
    layout: WaterLayout
): BridgeSpan[] {
    const cx = width / 2;
    const cy = height / 2;
    const halfW = layout.riverHalfWidthFr * width;
    const outerR = Math.hypot(width, height);
    const connectR = layout.dryCenterFr * width;
    const amp = (layout.meanderAmpFr ?? 0) * width;
    const cycles = layout.meanderCycles ?? 0;
    const halfAlong = layout.bridgeHalfLenFr * width;
    const halfAcross = Math.max(layout.bridgeHalfWidthFr * width, halfW + CELL);
    const br = layout.bridgeRadiusFr * width;
    const bridges: BridgeSpan[] = [];

    // Pair adjacent spoke angles: (0,1), (2,3), (4,5) → three U-shaped rivers.
    const angles = [...layout.spokeAnglesDeg].sort((a, b) => a - b);
    for (let p = 0; p + 1 < angles.length; p += 2) {
        const degA = angles[p]!;
        const degB = angles[p + 1]!;
        const radA = (degA * Math.PI) / 180;
        const radB = (degB * Math.PI) / 180;
        const uxA = Math.cos(radA);
        const uyA = Math.sin(radA);
        const uxB = Math.cos(radB);
        const uyB = Math.sin(radB);
        const phaseA = degA * 0.17;
        const phaseB = degB * 0.17;

        const paintSpoke = (ux: number, uy: number, phase: number): void => {
            let prev = spokePoint(cx, cy, ux, uy, connectR, connectR, outerR, amp, cycles, phase);
            for (let i = 1; i <= RIVER_SEGMENTS; i++) {
                const r = connectR + ((outerR - connectR) * i) / RIVER_SEGMENTS;
                const cur = spokePoint(cx, cy, ux, uy, r, connectR, outerR, amp, cycles, phase);
                paintCapsule(waterGrid, cols, rows, prev.x, prev.y, cur.x, cur.y, halfW, 1);
                prev = cur;
            }
        };

        paintSpoke(uxA, uyA, phaseA);
        paintSpoke(uxB, uyB, phaseB);

        // Join the two inner ends with an arc that bulges slightly outward (dry hub stays clear).
        const endA = spokePoint(cx, cy, uxA, uyA, connectR, connectR, outerR, amp, cycles, phaseA);
        const endB = spokePoint(cx, cy, uxB, uyB, connectR, connectR, outerR, amp, cycles, phaseB);
        const delta = shortestDegDelta(degA, degB);
        let prevArc: { x: number; y: number } = endA;
        for (let i = 1; i <= ARC_SEGMENTS; i++) {
            const t = i / ARC_SEGMENTS;
            const deg = degA + delta * t;
            const rad = (deg * Math.PI) / 180;
            // Outward bulge so the bend sits outside the dry hub.
            const r = connectR + halfW * 1.2 * Math.sin(Math.PI * t);
            const cur: { x: number; y: number } =
                i === ARC_SEGMENTS
                    ? endB
                    : { x: cx + Math.cos(rad) * r, y: cy + Math.sin(rad) * r };
            paintCapsule(waterGrid, cols, rows, prevArc.x, prevArc.y, cur.x, cur.y, halfW, 1);
            prevArc = cur;
        }

        // Bridge on each radial leg.
        if (br > connectR && br < outerR) {
            paintBridgeAt(
                waterGrid,
                cols,
                rows,
                spokePoint(cx, cy, uxA, uyA, br, connectR, outerR, amp, cycles, phaseA),
                halfAlong,
                halfAcross,
                bridges
            );
            paintBridgeAt(
                waterGrid,
                cols,
                rows,
                spokePoint(cx, cy, uxB, uyB, br, connectR, outerR, amp, cycles, phaseB),
                halfAlong,
                halfAcross,
                bridges
            );
        }
    }

    // Keep the hub dry even if arc painting nicked it.
    paintCircle(waterGrid, cols, rows, cx, cy, connectR * 0.85, 0);
    return bridges;
}

export function buildArena(arenaId: ArenaId, playerCount: number, rng: RandomNumberGenerator): ArenaState {
    const def = ARENAS[arenaId];
    const width = def.cols * CELL;
    const height = def.rows * CELL;
    const walkableGrid = new Uint8Array(def.cols * def.rows).fill(1);
    const waterGrid = new Uint8Array(def.cols * def.rows);
    let bridgeSpans: BridgeSpan[] | undefined;

    for (const feature of def.features) {
        if (feature.kind === 'circle') {
            paintCircle(walkableGrid, def.cols, def.rows, feature.fx * width, feature.fy * height, feature.fr * width, 0);
        } else {
            paintRect(
                walkableGrid,
                def.cols,
                def.rows,
                feature.fx * width,
                feature.fy * height,
                feature.fw * width,
                feature.fh * height,
                0
            );
        }
    }

    if (def.water) {
        bridgeSpans = paintWaterLayout(waterGrid, def.cols, def.rows, width, height, def.water);
    }

    const spawns = def.spawns.slice(0, Math.max(playerCount, 1)).map(s => ({ x: s.fx * width, y: s.fy * height }));

    // Ensure spawn areas are dry walkable land even if a feature/river overlaps.
    for (const spawn of spawns) {
        paintCircle(walkableGrid, def.cols, def.rows, spawn.x, spawn.y, SPAWN_CLEAR_RADIUS, 1);
        paintCircle(waterGrid, def.cols, def.rows, spawn.x, spawn.y, SPAWN_CLEAR_RADIUS, 0);
    }

    const arena: ArenaState = {
        arenaId,
        width,
        height,
        cols: def.cols,
        rows: def.rows,
        walkable: packWalkable(walkableGrid),
        water: packWalkable(waterGrid),
        bridgeSpans,
        mines: [],
        spawns
    };
    Object.defineProperty(arena, 'walkableGrid', {
        value: walkableGrid,
        writable: true,
        enumerable: false,
        configurable: true
    });
    Object.defineProperty(arena, 'waterGrid', {
        value: waterGrid,
        writable: true,
        enumerable: false,
        configurable: true
    });

    const mines: Mine[] = [];
    let mineSeq = 1;

    const tryAddMine = (x: number, y: number): boolean => {
        const clamped = findNearestLand(
            arena,
            Math.min(width - 40, Math.max(40, x)),
            Math.min(height - 40, Math.max(40, y))
        );
        if (!isWorldLand(arena, clamped.x, clamped.y)) return false;
        for (const m of mines) {
            const dx = m.x - clamped.x;
            const dy = m.y - clamped.y;
            if (dx * dx + dy * dy < MINE_MIN_SEPARATION * MINE_MIN_SEPARATION) return false;
        }
        mines.push({ id: `mine_${mineSeq++}`, x: clamped.x, y: clamped.y, extractorId: null });
        return true;
    };

    // Guaranteed starter mines around each spawn.
    for (const spawn of spawns) {
        let placed = 0;
        let attempts = 0;
        while (placed < SPAWN_MINES && attempts < 30) {
            attempts++;
            const angle = rng.next() * Math.PI * 2;
            const dist = SPAWN_MINE_DIST * (0.8 + rng.next() * 0.5);
            if (tryAddMine(spawn.x + Math.cos(angle) * dist, spawn.y + Math.sin(angle) * dist)) {
                placed++;
            }
        }
    }

    // Random scatter inside the arena's mine zones.
    for (const zone of def.mineZones) {
        const zcx = zone.fx * width;
        const zcy = zone.fy * height;
        const radius = zone.fr * width;
        let placed = 0;
        let attempts = 0;
        while (placed < zone.count && attempts < 40) {
            attempts++;
            const angle = rng.next() * Math.PI * 2;
            const dist = Math.sqrt(rng.next()) * radius;
            if (tryAddMine(zcx + Math.cos(angle) * dist, zcy + Math.sin(angle) * dist)) {
                placed++;
            }
        }
    }

    arena.mines = mines;
    return arena;
}
