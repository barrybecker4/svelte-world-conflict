import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { GoalDef, WebHockeyState } from '#lib/game/entities/gameTypes.js';
import { getPlayerGlow } from '#lib/game/constants/playerConfigs.js';
import { malletZoneBoundarySegments } from '#lib/game/table/malletZone.js';
import { viewFitBox, viewFitSize, viewRotationForSlot } from '#lib/game/table/viewTransform.js';

export interface RenderOverrides {
    /** Local predicted mallet (world coords). */
    localMallet?: { slotIndex: number; x: number; y: number };
    /** Speculative puck after local hit. */
    speculativePuck?: { x: number; y: number; vx: number; vy: number };
    /** Client-side flash for the goal that just scored (matches score SFX). */
    goalFlash?: { slotIndex: number; startedAt: number; durationMs: number };
}

/** Goal flash duration aligned with the score chime (~0.45s). */
export const GOAL_FLASH_MS = 550;

/**
 * Cached Voronoi zone segments. Must include table size — sealed bitmask alone
 * collides across matches (e.g. unsealed 5p then unsealed 4p both use key 0).
 */
const zoneLineCache = new Map<number, ReturnType<typeof malletZoneBoundarySegments>>();

function sealedGoalsMask(goals: GoalDef[]): number {
    return goals.reduce((acc, g) => acc | (g.sealed ? 1 << g.slotIndex : 0), 0);
}

/** Pack goal count + sealed mask so different table sizes never share a cache entry. */
export function zoneLinesCacheKey(goalCount: number, sealedMask: number): number {
    return (goalCount << 8) | (sealedMask & 0xff);
}

/** Resolve (and cache) mallet zone boundary segments for the current table. */
export function getMalletZoneLinesForRender(
    table: WebHockeyState['table']
): ReturnType<typeof malletZoneBoundarySegments> {
    const cacheKey = zoneLinesCacheKey(table.goals.length, sealedGoalsMask(table.goals));
    let zoneLines = zoneLineCache.get(cacheKey);
    if (!zoneLines) {
        zoneLines = malletZoneBoundarySegments(table.goals, table.vertices);
        zoneLineCache.set(cacheKey, zoneLines);
        if (zoneLineCache.size > 16) {
            const first = zoneLineCache.keys().next().value;
            if (first !== undefined) zoneLineCache.delete(first);
        }
    }
    return zoneLines;
}

/** Clears the render cache — used by tests to isolate table-size transitions. */
export function clearMalletZoneLineCache(): void {
    zoneLineCache.clear();
}

function computeViewScale(
    canvasW: number,
    canvasH: number,
    table: WebHockeyState['table'],
    viewSlot: number,
    pad: number
): number {
    const fit = viewFitSize(table, viewSlot);
    return Math.min((canvasW - pad * 2) / fit.width, (canvasH - pad * 2) / fit.height);
}

export function drawArenaFrame(
    ctx: CanvasRenderingContext2D,
    gameState: WebHockeyState,
    viewSlot: number,
    overrides: RenderOverrides = {}
): void {
    const { width, height } = ctx.canvas;
    const pad = 24;
    const table = gameState.table;
    const scale = computeViewScale(width, height, table, viewSlot, pad);
    if (!(scale > 0) || !Number.isFinite(scale)) return;
    const rot = viewRotationForSlot(table, viewSlot);

    ctx.fillStyle = '#042f2e';
    ctx.fillRect(0, 0, width, height);

    const box = viewFitBox(table, viewSlot);

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, scale);
    ctx.translate(-box.offsetX, -box.offsetY);
    ctx.rotate(rot);
    ctx.translate(-table.centerX, -table.centerY);

    // Table fill
    ctx.beginPath();
    const verts = table.vertices;
    if (verts.length) {
        ctx.moveTo(verts[0]!.x, verts[0]!.y);
        for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i]!.x, verts[i]!.y);
        ctx.closePath();
        ctx.fillStyle = '#0f766e';
        ctx.fill();
        ctx.strokeStyle = '#134e4a';
        ctx.lineWidth = 4 / scale;
        ctx.stroke();
    }

    // Goal end-zone tints + mouth markers (readable at top/bottom)
    const flash = overrides.goalFlash;
    let flashIntensity = 0;
    if (flash) {
        const elapsed = performance.now() - flash.startedAt;
        if (elapsed >= 0 && elapsed < flash.durationMs) {
            const t = elapsed / flash.durationMs;
            // Two bright pulses then fade — readable even on a fast puck
            flashIntensity = (1 - t) * (0.55 + 0.45 * Math.abs(Math.sin(t * Math.PI * 4)));
        }
    }
    for (const g of table.goals) {
        const pulse = flash?.slotIndex === g.slotIndex ? flashIntensity : 0;
        drawGoalZone(ctx, g, gameState, scale, pulse);
    }

    // Walls
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 6 / scale;
    ctx.lineCap = 'round';
    for (const w of table.walls) {
        ctx.beginPath();
        ctx.moveTo(w.ax, w.ay);
        ctx.lineTo(w.bx, w.by);
        ctx.stroke();
    }

    // Center spot
    ctx.beginPath();
    ctx.arc(table.centerX, table.centerY, 8, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 2 / scale;
    ctx.stroke();

    // Mallet zone boundaries (Voronoi edges between seats)
    const zoneLines = getMalletZoneLinesForRender(table);
    if (zoneLines.length) {
        ctx.beginPath();
        for (const s of zoneLines) {
            ctx.moveTo(s.ax, s.ay);
            ctx.lineTo(s.bx, s.by);
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.1)';
        ctx.lineWidth = 4 / scale;
        ctx.lineCap = 'round';
        ctx.stroke();
    }

    // Mallets
    for (const player of gameState.players) {
        const m = gameState.mallets[player.slotIndex];
        if (!m?.active) continue;
        let x = m.x;
        let y = m.y;
        if (overrides.localMallet?.slotIndex === player.slotIndex) {
            x = overrides.localMallet.x;
            y = overrides.localMallet.y;
        }
        drawMallet(ctx, x, y, player.color, getPlayerGlow(player.slotIndex), scale);
    }

    // Puck
    const puck = overrides.speculativePuck ?? gameState.puck;
    drawPuck(ctx, puck.x, puck.y, scale);

    ctx.restore();
}

function drawGoalZone(
    ctx: CanvasRenderingContext2D,
    g: GoalDef,
    gameState: WebHockeyState,
    scale: number,
    flashIntensity = 0
): void {
    const player = gameState.players.find(p => p.slotIndex === g.slotIndex);
    const color = g.sealed ? '#64748b' : (player?.color ?? '#e2e8f0');
    const flash = Math.max(0, Math.min(1, flashIntensity));

    // Soft crease toward center (brightens on score)
    const depth = 48 + flash * 18;
    const ix = -g.outwardX * depth;
    const iy = -g.outwardY * depth;
    ctx.beginPath();
    ctx.moveTo(g.ax, g.ay);
    ctx.lineTo(g.bx, g.by);
    ctx.lineTo(g.bx + ix, g.by + iy);
    ctx.lineTo(g.ax + ix, g.ay + iy);
    ctx.closePath();
    const baseAlpha = g.sealed ? 0.25 : 0.22;
    ctx.fillStyle = g.sealed
        ? `rgba(100,116,139,${baseAlpha + flash * 0.35})`
        : hexToRgba(color, baseAlpha + flash * 0.55);
    ctx.fill();

    // Goal mouth (+ glow when scored into)
    ctx.beginPath();
    ctx.moveTo(g.ax, g.ay);
    ctx.lineTo(g.bx, g.by);
    if (flash > 0.02) {
        ctx.shadowColor = color;
        ctx.shadowBlur = (28 + flash * 40) / scale;
        ctx.strokeStyle = hexToRgba('#ffffff', 0.35 + flash * 0.65);
        ctx.lineWidth = (14 + flash * 16) / scale;
    } else {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = color;
        ctx.lineWidth = 14 / scale;
    }
    ctx.lineCap = 'butt';
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Colored mouth on top of white flash so player identity stays clear
    if (flash > 0.02) {
        ctx.beginPath();
        ctx.moveTo(g.ax, g.ay);
        ctx.lineTo(g.bx, g.by);
        ctx.strokeStyle = color;
        ctx.lineWidth = (10 + flash * 8) / scale;
        ctx.stroke();
    }

    // Outer posts
    ctx.fillStyle = color;
    const pr = 5 + flash * 4;
    ctx.beginPath();
    ctx.arc(g.ax, g.ay, pr, 0, Math.PI * 2);
    ctx.arc(g.bx, g.by, pr, 0, Math.PI * 2);
    ctx.fill();
}

function hexToRgba(hex: string, alpha: number): string {
    const h = hex.replace('#', '');
    if (h.length !== 6) return `rgba(226,232,240,${alpha})`;
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
}

function drawMallet(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    glow: string,
    scale: number
): void {
    const r = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 12 / scale;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2 / scale;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15,23,42,0.35)';
    ctx.fill();
}

function drawPuck(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
    const r = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.shadowColor = '#94a3b8';
    ctx.shadowBlur = 8 / scale;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2 / scale;
    ctx.stroke();
}

/** Convert canvas pixel coords to world coords given view. */
export function canvasToWorld(
    canvas: HTMLCanvasElement,
    clientX: number,
    clientY: number,
    gameState: WebHockeyState,
    viewSlot: number
): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * canvas.width;
    const py = ((clientY - rect.top) / rect.height) * canvas.height;
    const pad = 24;
    const table = gameState.table;
    const scale = computeViewScale(canvas.width, canvas.height, table, viewSlot, pad);
    const rot = viewRotationForSlot(table, viewSlot);
    const box = viewFitBox(table, viewSlot);
    let x = px - canvas.width / 2;
    let y = py - canvas.height / 2;
    x = x / scale + box.offsetX;
    y = y / scale + box.offsetY;
    const c = Math.cos(-rot);
    const s = Math.sin(-rot);
    const rx = x * c - y * s;
    const ry = x * s + y * c;
    return { x: rx + table.centerX, y: ry + table.centerY };
}
