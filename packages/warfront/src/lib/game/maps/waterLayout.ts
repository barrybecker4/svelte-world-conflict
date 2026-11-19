import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { BridgeSpan, WaterLayout } from '#lib/game/maps/arenaDefs.js';
import { paintCapsule, paintCircle, paintOrientedRect } from '#lib/game/maps/gridPaint.js';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;
const RIVER_SEGMENTS = 28;
const ARC_SEGMENTS = 12;

interface SpokePoint {
    x: number;
    y: number;
    tx: number;
    ty: number;
}

interface SpokePaintContext {
    cx: number;
    cy: number;
    connectR: number;
    outerR: number;
    amp: number;
    cycles: number;
    halfW: number;
}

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
): SpokePoint {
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
    at: SpokePoint,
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
function signedDegDelta(from: number, to: number): number {
    let d = to - from;
    while (d > 180) d -= 360;
    while (d <= -180) d += 360;
    return d;
}

function paintRiverSpoke(
    waterGrid: Uint8Array,
    cols: number,
    rows: number,
    ctx: SpokePaintContext,
    ux: number,
    uy: number,
    phase: number
): void {
    let prev = spokePoint(
        ctx.cx,
        ctx.cy,
        ux,
        uy,
        ctx.connectR,
        ctx.connectR,
        ctx.outerR,
        ctx.amp,
        ctx.cycles,
        phase
    );
    for (let i = 1; i <= RIVER_SEGMENTS; i++) {
        const r = ctx.connectR + ((ctx.outerR - ctx.connectR) * i) / RIVER_SEGMENTS;
        const cur = spokePoint(
            ctx.cx,
            ctx.cy,
            ux,
            uy,
            r,
            ctx.connectR,
            ctx.outerR,
            ctx.amp,
            ctx.cycles,
            phase
        );
        paintCapsule(waterGrid, cols, rows, prev.x, prev.y, cur.x, cur.y, ctx.halfW, 1);
        prev = cur;
    }
}

function paintHubArc(
    waterGrid: Uint8Array,
    cols: number,
    rows: number,
    ctx: SpokePaintContext,
    degA: number,
    degB: number,
    endA: SpokePoint,
    endB: SpokePoint
): void {
    const delta = signedDegDelta(degA, degB);
    let prevArc: { x: number; y: number } = endA;
    for (let i = 1; i <= ARC_SEGMENTS; i++) {
        const t = i / ARC_SEGMENTS;
        const deg = degA + delta * t;
        const rad = (deg * Math.PI) / 180;
        // Outward bulge so the bend sits outside the dry hub.
        const r = ctx.connectR + ctx.halfW * 1.2 * Math.sin(Math.PI * t);
        const cur: { x: number; y: number } =
            i === ARC_SEGMENTS
                ? endB
                : { x: ctx.cx + Math.cos(rad) * r, y: ctx.cy + Math.sin(rad) * r };
        paintCapsule(waterGrid, cols, rows, prevArc.x, prevArc.y, cur.x, cur.y, ctx.halfW, 1);
        prevArc = cur;
    }
}

function paintSpokeBridges(
    waterGrid: Uint8Array,
    cols: number,
    rows: number,
    ctx: SpokePaintContext,
    br: number,
    halfAlong: number,
    halfAcross: number,
    bridges: BridgeSpan[],
    uxA: number,
    uyA: number,
    phaseA: number,
    uxB: number,
    uyB: number,
    phaseB: number
): void {
    if (!(br > ctx.connectR && br < ctx.outerR)) return;
    paintBridgeAt(
        waterGrid,
        cols,
        rows,
        spokePoint(
            ctx.cx,
            ctx.cy,
            uxA,
            uyA,
            br,
            ctx.connectR,
            ctx.outerR,
            ctx.amp,
            ctx.cycles,
            phaseA
        ),
        halfAlong,
        halfAcross,
        bridges
    );
    paintBridgeAt(
        waterGrid,
        cols,
        rows,
        spokePoint(
            ctx.cx,
            ctx.cy,
            uxB,
            uyB,
            br,
            ctx.connectR,
            ctx.outerR,
            ctx.amp,
            ctx.cycles,
            phaseB
        ),
        halfAlong,
        halfAcross,
        bridges
    );
}

export function paintWaterLayout(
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
    const ctx: SpokePaintContext = { cx, cy, connectR, outerR, amp, cycles, halfW };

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

        paintRiverSpoke(waterGrid, cols, rows, ctx, uxA, uyA, phaseA);
        paintRiverSpoke(waterGrid, cols, rows, ctx, uxB, uyB, phaseB);

        const endA = spokePoint(
            cx,
            cy,
            uxA,
            uyA,
            connectR,
            connectR,
            outerR,
            amp,
            cycles,
            phaseA
        );
        const endB = spokePoint(
            cx,
            cy,
            uxB,
            uyB,
            connectR,
            connectR,
            outerR,
            amp,
            cycles,
            phaseB
        );
        paintHubArc(waterGrid, cols, rows, ctx, degA, degB, endA, endB);
        paintSpokeBridges(
            waterGrid,
            cols,
            rows,
            ctx,
            br,
            halfAlong,
            halfAcross,
            bridges,
            uxA,
            uyA,
            phaseA,
            uxB,
            uyB,
            phaseB
        );
    }

    // Keep the hub dry even if arc painting nicked it.
    paintCircle(waterGrid, cols, rows, cx, cy, connectR * 0.85, 0);
    return bridges;
}
