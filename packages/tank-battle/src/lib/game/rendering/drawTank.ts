import type { TankDamageLevel } from './tankDamageLevel';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';

const HULL_LENGTH = 22;
const HULL_WIDTH = 14;
const HULL_RADIUS = 3;
const TRACK_LENGTH = 22;
const TRACK_WIDTH = 4;
const TRACK_OFFSET = 7;
const TURRET_RADIUS = 5;
const BARREL_START = 5;
const BARREL_END = TANK_BATTLE_CONSTANTS.BARREL_TIP_OFFSET;
const BARREL_HEIGHT = 4;

const HULL_X = -HULL_LENGTH / 2;
const HULL_Y = -HULL_WIDTH / 2;

interface ChunkCut {
    cx: number;
    cy: number;
    w: number;
    h: number;
    angle: number;
}

const DAMAGED_HULL_CHUNKS: ChunkCut[] = [
    { cx: -4, cy: HULL_Y, w: 5, h: 4, angle: -0.3 },
    { cx: 7, cy: 2, w: 4, h: 5, angle: 0.6 },
    { cx: -7, cy: 3, w: 4, h: 3.5, angle: -0.8 }
];

const CRITICAL_HULL_CHUNKS: ChunkCut[] = [
    ...DAMAGED_HULL_CHUNKS,
    { cx: 0, cy: HULL_Y + HULL_WIDTH, w: 6, h: 4.5, angle: 0.2 },
    { cx: HULL_X + HULL_LENGTH, cy: -1, w: 5, h: 5, angle: 1.1 },
    { cx: -9, cy: -2, w: 4.5, h: 4, angle: -1.4 }
];

const DAMAGED_TRACK_CHUNKS: ChunkCut[] = [
    { cx: -6, cy: -TRACK_OFFSET, w: 4, h: 3, angle: 0 },
    { cx: 5, cy: TRACK_OFFSET, w: 4, h: 3, angle: 0.4 }
];

function drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.arcTo(x + w, y, x + w, y + radius, radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
    ctx.lineTo(x + radius, y + h);
    ctx.arcTo(x, y + h, x, y + h - radius, radius);
    ctx.lineTo(x, y + radius);
    ctx.arcTo(x, y, x + radius, y, radius);
    ctx.closePath();
}

function drawIrregularBorder(
    ctx: CanvasRenderingContext2D,
    glow: string,
    glowScale: number,
    damageLevel: TankDamageLevel
) {
    const jag = damageLevel === 'critical' ? 2.2 : 1.4;
    const inset = damageLevel === 'critical' ? 2.5 : 1.5;

    ctx.strokeStyle = glow;
    ctx.globalAlpha = 0.75 * glowScale;
    ctx.lineWidth = 1.2;
    ctx.lineJoin = 'bevel';

    ctx.beginPath();
    ctx.moveTo(HULL_X + HULL_RADIUS, HULL_Y);
    ctx.lineTo(-3, HULL_Y - jag * 0.3);
    ctx.lineTo(0, HULL_Y + jag * 0.2);
    ctx.lineTo(4, HULL_Y - jag * 0.5);
    ctx.lineTo(HULL_X + HULL_LENGTH - HULL_RADIUS - inset, HULL_Y);
    ctx.lineTo(HULL_X + HULL_LENGTH, -2);
    ctx.lineTo(HULL_X + HULL_LENGTH - inset, 0);
    ctx.lineTo(HULL_X + HULL_LENGTH, 2);
    ctx.lineTo(HULL_X + HULL_LENGTH - HULL_RADIUS, HULL_Y + HULL_WIDTH);
    ctx.lineTo(2, HULL_Y + HULL_WIDTH + jag * 0.4);
    ctx.lineTo(-4, HULL_Y + HULL_WIDTH - jag * 0.2);
    ctx.lineTo(HULL_X + HULL_RADIUS + inset, HULL_Y + HULL_WIDTH);
    ctx.lineTo(HULL_X, 3);
    ctx.lineTo(HULL_X + inset, 0);
    ctx.lineTo(HULL_X, -3);
    ctx.lineTo(HULL_X + HULL_RADIUS, HULL_Y);
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 1;
}

function cutChunks(ctx: CanvasRenderingContext2D, chunks: ChunkCut[]) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0, 0, 0, 1)';

    for (const chunk of chunks) {
        ctx.save();
        ctx.translate(chunk.cx, chunk.cy);
        ctx.rotate(chunk.angle);
        ctx.beginPath();
        ctx.moveTo(-chunk.w / 2, -chunk.h / 2);
        ctx.lineTo(chunk.w / 2, -chunk.h / 2 + 1);
        ctx.lineTo(chunk.w / 2 - 1, chunk.h / 2);
        ctx.lineTo(-chunk.w / 2 + 1.5, chunk.h / 2 - 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    ctx.restore();
}

function drawTracks(ctx: CanvasRenderingContext2D, damageLevel: TankDamageLevel) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    const trackX = -TRACK_LENGTH / 2;
    const trackY = (y: number) => y - TRACK_WIDTH / 2;

    drawRoundedRect(ctx, trackX, trackY(-TRACK_OFFSET), TRACK_LENGTH, TRACK_WIDTH, 2);
    ctx.fill();
    drawRoundedRect(ctx, trackX, trackY(TRACK_OFFSET), TRACK_LENGTH, TRACK_WIDTH, 2);
    ctx.fill();

    if (damageLevel === 'critical') {
        cutChunks(ctx, DAMAGED_TRACK_CHUNKS);
    }
}

function drawHull(
    ctx: CanvasRenderingContext2D,
    color: string,
    glow: string,
    glowScale: number,
    damageLevel: TankDamageLevel
) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 12 * glowScale;
    ctx.fillStyle = color;
    drawRoundedRect(ctx, HULL_X, HULL_Y, HULL_LENGTH, HULL_WIDTH, HULL_RADIUS);
    ctx.fill();
    ctx.shadowBlur = 0;

    if (damageLevel === 'damaged') {
        cutChunks(ctx, DAMAGED_HULL_CHUNKS);
        drawIrregularBorder(ctx, glow, glowScale, damageLevel);
    } else if (damageLevel === 'critical') {
        cutChunks(ctx, CRITICAL_HULL_CHUNKS);
        drawIrregularBorder(ctx, glow, glowScale, damageLevel);
    } else {
        ctx.strokeStyle = glow;
        ctx.globalAlpha = 0.6 * glowScale;
        ctx.lineWidth = 1;
        drawRoundedRect(ctx, HULL_X, HULL_Y, HULL_LENGTH, HULL_WIDTH, HULL_RADIUS);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
}

function drawTurret(ctx: CanvasRenderingContext2D, glow: string, glowScale: number, damageLevel: TankDamageLevel) {
    const radius = damageLevel === 'critical' ? TURRET_RADIUS - 1.5 : TURRET_RADIUS;

    ctx.shadowColor = glow;
    ctx.shadowBlur = 8 * glowScale;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    if (damageLevel === 'critical') {
        cutChunks(ctx, [{ cx: 2, cy: -3, w: 3.5, h: 3, angle: 0.5 }]);
    }
}

function drawBarrel(
    ctx: CanvasRenderingContext2D,
    glow: string,
    glowScale: number,
    damageLevel: TankDamageLevel
) {
    const barrelEnd = damageLevel === 'critical' ? BARREL_END - 6 : BARREL_END;
    const barrelYOffset = damageLevel === 'critical' ? 2 : 0;
    const barrelHeight = damageLevel === 'critical' ? BARREL_HEIGHT - 1 : BARREL_HEIGHT;

    ctx.shadowColor = glow;
    ctx.shadowBlur = 8 * glowScale;
    ctx.fillStyle = glow;
    ctx.fillRect(BARREL_START, -barrelHeight / 2 + barrelYOffset, barrelEnd - BARREL_START, barrelHeight);
    ctx.shadowBlur = 0;

    if (damageLevel !== 'healthy') {
        cutChunks(ctx, [{ cx: barrelEnd - 2, cy: barrelYOffset, w: 3, h: 4, angle: 0.3 }]);
    }
}

function drawDamageOverlay(
    ctx: CanvasRenderingContext2D,
    damageLevel: TankDamageLevel,
    animTime: number
) {
    if (damageLevel === 'healthy') return;

    if (damageLevel === 'damaged') {
        drawSmokePuff(ctx, -4, -12, 3, 0.25);
        drawSmokePuff(ctx, 5, -11, 2.5, 0.2);
        return;
    }

    drawSmokePuff(ctx, -6, -13, 4, 0.35);
    drawSmokePuff(ctx, 0, -14, 3.5, 0.3);
    drawSmokePuff(ctx, 6, -12, 4, 0.35);

    if (Math.sin(animTime * 0.02) > 0.3) {
        drawSpark(ctx, 4, -2);
        drawSpark(ctx, -3, 3);
    }
    if (Math.sin(animTime * 0.015 + 1) > 0.5) {
        drawSpark(ctx, -5, -1);
    }
}

function drawSmokePuff(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    alpha: number
) {
    ctx.fillStyle = `rgba(249, 115, 22, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
}

function drawSpark(ctx: CanvasRenderingContext2D, x: number, y: number) {
    ctx.fillStyle = '#fef08a';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.arc(x, y, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
}

export function drawTank(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    color: string,
    glow: string,
    damageLevel: TankDamageLevel = 'healthy',
    animTime = 0
) {
    const glowScale =
        damageLevel === 'critical'
            ? 0.45 + Math.abs(Math.sin(animTime * 0.012)) * 0.25
            : damageLevel === 'damaged'
              ? 0.7
              : 1;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    drawTracks(ctx, damageLevel);
    drawHull(ctx, color, glow, glowScale, damageLevel);
    drawTurret(ctx, glow, glowScale, damageLevel);
    drawBarrel(ctx, glow, glowScale, damageLevel);
    drawDamageOverlay(ctx, damageLevel, animTime);

    ctx.restore();
}
