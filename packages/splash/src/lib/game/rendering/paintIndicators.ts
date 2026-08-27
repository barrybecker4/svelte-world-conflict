import { SPLASH_CONSTANTS, type PaintMode } from '$lib/game/constants/gameConstants';
import type { PaintIndicator, Player, SeatRuntime } from '$lib/game/entities/gameTypes';

export interface VisiblePaintIndicator {
    slotIndex: number;
    color: string;
    cell: number;
    mode: PaintMode;
}

/** Seats with an active indicator (all players, including local and AI). */
export function visiblePaintIndicators(
    seats: readonly SeatRuntime[],
    players: readonly Player[]
): VisiblePaintIndicator[] {
    const out: VisiblePaintIndicator[] = [];
    for (const seat of seats) {
        const indicator = seat.paintIndicator;
        if (!indicator?.active) continue;
        const player = players.find(p => p.slotIndex === seat.slotIndex);
        if (!player) continue;
        out.push({
            slotIndex: seat.slotIndex,
            color: player.color,
            cell: indicator.cell,
            mode: indicator.mode
        });
    }
    return out;
}

export function cellCenterCss(
    cell: number,
    width: number,
    height: number,
    gridN: number = SPLASH_CONSTANTS.GRID_N
): { x: number; y: number } {
    const i = cell % gridN;
    const j = Math.floor(cell / gridN);
    const cellW = width / gridN;
    const cellH = height / gridN;
    return {
        x: (i + 0.5) * cellW,
        y: (gridN - 1 - j + 0.5) * cellH
    };
}

function roundedRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
): void {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

/** Dark disc + neon ring so the glyph pops over bright soup / walls. */
function drawIndicatorHalo(
    ctx: CanvasRenderingContext2D,
    playerColor: string,
    size: number
): void {
    const s = size;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.85, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, s * 0.78, 0, Math.PI * 2);
    ctx.strokeStyle = playerColor;
    ctx.lineWidth = Math.max(2, s * 0.12);
    ctx.shadowColor = playerColor;
    ctx.shadowBlur = s * 0.55;
    ctx.stroke();
    ctx.shadowBlur = 0;
}

function withNeonGlow(ctx: CanvasRenderingContext2D, playerColor: string, size: number): void {
    ctx.shadowColor = playerColor;
    ctx.shadowBlur = size * 0.45;
}

function clearGlow(ctx: CanvasRenderingContext2D): void {
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
}

/** Compact pen glyph: bright body + neon player-colored tip. */
export function drawPenIndicator(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    playerColor: string,
    size: number
): void {
    const s = size;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((-35 * Math.PI) / 180);

    drawIndicatorHalo(ctx, playerColor, s);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = Math.max(1.75, s * 0.1);

    // Barrel (bright so it reads against dark halo)
    ctx.fillStyle = '#f8fafc';
    roundedRectPath(ctx, -s * 0.18, -s * 0.55, s * 0.36, s * 0.7, s * 0.08);
    ctx.fill();
    ctx.stroke();

    // Neon grip band
    withNeonGlow(ctx, playerColor, s);
    ctx.fillStyle = playerColor;
    ctx.fillRect(-s * 0.18, -s * 0.12, s * 0.36, s * 0.22);
    clearGlow(ctx);

    // Nib (neon tip)
    ctx.beginPath();
    ctx.moveTo(-s * 0.14, s * 0.15);
    ctx.lineTo(s * 0.14, s * 0.15);
    ctx.lineTo(0, s * 0.55);
    ctx.closePath();
    withNeonGlow(ctx, playerColor, s);
    ctx.fillStyle = playerColor;
    ctx.fill();
    clearGlow(ctx);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = Math.max(1.25, s * 0.07);
    ctx.stroke();

    ctx.restore();
}

/** Compact eraser glyph: bright body + neon player-colored band. */
export function drawEraserIndicator(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    playerColor: string,
    size: number
): void {
    const s = size;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((-20 * Math.PI) / 180);

    drawIndicatorHalo(ctx, playerColor, s);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = Math.max(1.75, s * 0.1);

    // Main block (bright)
    ctx.fillStyle = '#f8fafc';
    roundedRectPath(ctx, -s * 0.45, -s * 0.28, s * 0.9, s * 0.56, s * 0.1);
    ctx.fill();
    ctx.stroke();

    // Neon band across the eraser
    withNeonGlow(ctx, playerColor, s);
    ctx.fillStyle = playerColor;
    ctx.fillRect(-s * 0.45, -s * 0.08, s * 0.9, s * 0.2);
    clearGlow(ctx);

    // Soft end hint
    ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
    ctx.fillRect(s * 0.22, -s * 0.28, s * 0.23, s * 0.56);

    ctx.restore();
}

export function drawPaintIndicators(
    ctx: CanvasRenderingContext2D,
    indicators: readonly VisiblePaintIndicator[],
    width: number,
    height: number,
    gridN: number = SPLASH_CONSTANTS.GRID_N
): void {
    if (indicators.length === 0) return;
    const cellSize = Math.min(width, height) / gridN;
    const iconSize = Math.max(22, Math.min(42, cellSize * 5.25));

    for (const ind of indicators) {
        const { x, y } = cellCenterCss(ind.cell, width, height, gridN);
        if (ind.mode === 'build') {
            drawPenIndicator(ctx, x, y, ind.color, iconSize);
        } else {
            drawEraserIndicator(ctx, x, y, ind.color, iconSize);
        }
    }
}

/** Default inactive indicator used when clearing / initializing. */
export function inactivePaintIndicator(
    mode: PaintMode = 'build',
    cell = 0
): PaintIndicator {
    return { cell, mode, active: false };
}
