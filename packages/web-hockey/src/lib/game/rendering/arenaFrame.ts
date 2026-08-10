import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { GoalDef, WebHockeyState } from '$lib/game/entities/gameTypes';
import { getPlayerGlow } from '$lib/game/constants/playerConfigs';
import { viewFitSize, viewRotationForSlot } from '$lib/game/table/geometry';

export interface RenderOverrides {
    /** Local predicted mallet (world coords). */
    localMallet?: { slotIndex: number; x: number; y: number };
    /** Speculative puck after local hit. */
    speculativePuck?: { x: number; y: number; vx: number; vy: number };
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

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, scale);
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
    for (const g of table.goals) {
        drawGoalZone(ctx, g, gameState, scale);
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

    // Center line (2p) / center spot
    ctx.beginPath();
    ctx.arc(table.centerX, table.centerY, 8, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2 / scale;
    ctx.stroke();
    if (gameState.tableSize === 2) {
        ctx.beginPath();
        ctx.moveTo(table.centerX - table.width * 0.42, table.centerY);
        ctx.lineTo(table.centerX + table.width * 0.42, table.centerY);
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 2 / scale;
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
    scale: number
): void {
    const player = gameState.players.find(p => p.slotIndex === g.slotIndex);
    const color = g.sealed ? '#64748b' : (player?.color ?? '#e2e8f0');

    // Soft crease toward center
    const depth = 48;
    const ix = -g.outwardX * depth;
    const iy = -g.outwardY * depth;
    ctx.beginPath();
    ctx.moveTo(g.ax, g.ay);
    ctx.lineTo(g.bx, g.by);
    ctx.lineTo(g.bx + ix, g.by + iy);
    ctx.lineTo(g.ax + ix, g.ay + iy);
    ctx.closePath();
    ctx.fillStyle = g.sealed ? 'rgba(100,116,139,0.25)' : hexToRgba(color, 0.22);
    ctx.fill();

    // Goal mouth
    ctx.beginPath();
    ctx.moveTo(g.ax, g.ay);
    ctx.lineTo(g.bx, g.by);
    ctx.strokeStyle = color;
    ctx.lineWidth = 14 / scale;
    ctx.lineCap = 'butt';
    ctx.stroke();

    // Outer posts
    ctx.fillStyle = color;
    const pr = 5;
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
    let x = px - canvas.width / 2;
    let y = py - canvas.height / 2;
    x /= scale;
    y /= scale;
    const c = Math.cos(-rot);
    const s = Math.sin(-rot);
    const rx = x * c - y * s;
    const ry = x * s + y * c;
    return { x: rx + table.centerX, y: ry + table.centerY };
}
