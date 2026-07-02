import type { ShipState } from '$lib/game/entities/gameTypes';

const THRUST_OUTER_NOZZLE_X = -10;
const THRUST_INNER_NOZZLE_X = -8;
const THRUST_FLICKER_BASE = 0.85;
const THRUST_FLICKER_AMP = 0.15;
const THRUST_FLICKER_PERIOD_MS = 45;
const THRUST_LENGTH_BASE = 8;
const THRUST_LENGTH_AMP = 2.5;
const THRUST_LENGTH_PERIOD_MS = 60;
const THRUST_WIDTH_BASE = 3.5;
const THRUST_WIDTH_AMP = 0.8;
const THRUST_WIDTH_PERIOD_MS = 35;
const THRUST_OUTER_TIP_RATIO = 0.55;
const THRUST_INNER_TIP_BACK_RATIO = 0.65;
const THRUST_INNER_TIP_FRONT_RATIO = 0.35;
const THRUST_INNER_WIDTH_RATIO = 0.45;
const THRUST_OUTER_SHADOW_BLUR = 8;
const THRUST_INNER_SHADOW_BLUR = 4;
const THRUST_GLOW_COLOR = '#f97316';
const THRUST_OUTER_COLOR = 'rgba(251, 146, 60, 0.85)';
const THRUST_INNER_COLOR = 'rgba(254, 240, 138, 0.95)';

function drawThrustFlame(ctx: CanvasRenderingContext2D): void {
    const t = Date.now();
    const flicker = THRUST_FLICKER_BASE + Math.sin(t / THRUST_FLICKER_PERIOD_MS) * THRUST_FLICKER_AMP;
    const length = (THRUST_LENGTH_BASE + Math.sin(t / THRUST_LENGTH_PERIOD_MS) * THRUST_LENGTH_AMP) * flicker;
    const halfWidth = THRUST_WIDTH_BASE + Math.sin(t / THRUST_WIDTH_PERIOD_MS) * THRUST_WIDTH_AMP;
    const innerHalfWidth = halfWidth * THRUST_INNER_WIDTH_RATIO;

    ctx.save();
    ctx.shadowColor = THRUST_GLOW_COLOR;
    ctx.shadowBlur = THRUST_OUTER_SHADOW_BLUR;

    ctx.beginPath();
    ctx.moveTo(THRUST_OUTER_NOZZLE_X, 0);
    ctx.lineTo(THRUST_OUTER_NOZZLE_X - length, -halfWidth);
    ctx.lineTo(THRUST_OUTER_NOZZLE_X - length * THRUST_OUTER_TIP_RATIO, 0);
    ctx.lineTo(THRUST_OUTER_NOZZLE_X - length, halfWidth);
    ctx.closePath();
    ctx.fillStyle = THRUST_OUTER_COLOR;
    ctx.fill();

    ctx.shadowBlur = THRUST_INNER_SHADOW_BLUR;
    ctx.beginPath();
    ctx.moveTo(THRUST_INNER_NOZZLE_X, 0);
    ctx.lineTo(THRUST_INNER_NOZZLE_X - length * THRUST_INNER_TIP_BACK_RATIO, -innerHalfWidth);
    ctx.lineTo(THRUST_INNER_NOZZLE_X - length * THRUST_INNER_TIP_FRONT_RATIO, 0);
    ctx.lineTo(THRUST_INNER_NOZZLE_X - length * THRUST_INNER_TIP_BACK_RATIO, innerHalfWidth);
    ctx.closePath();
    ctx.fillStyle = THRUST_INNER_COLOR;
    ctx.fill();

    ctx.restore();
}

export function drawShip(
    ctx: CanvasRenderingContext2D,
    ship: ShipState,
    color: string,
    glow: string,
    options: { ghosted?: boolean; localPlayer?: boolean } = {}
): void {
    const { ghosted = false, localPlayer = false } = options;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);

    const alpha = ghosted ? 0.35 : 1;
    ctx.globalAlpha = alpha;

    if (ship.invulnerableTicks > 0 && localPlayer) {
        ctx.globalAlpha = 0.5 + Math.sin(Date.now() / 80) * 0.3;
    }

    if (ship.control.thrust) {
        drawThrustFlame(ctx);
    }

    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-10, -8);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 8);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.shadowColor = glow;
    ctx.shadowBlur = ghosted ? 4 : 12;
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = glow;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
}

export function drawPlanet(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
    const gradient = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, radius * 0.1, x, y, radius);
    gradient.addColorStop(0, '#6b7280');
    gradient.addColorStop(0.6, '#374151');
    gradient.addColorStop(1, '#1f2937');
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = '#4b5563';
    ctx.lineWidth = 2;
    ctx.stroke();
}

export function drawPhoton(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#fbbf24';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.shadowBlur = 0;
}

export function drawExplosion(ctx: CanvasRenderingContext2D, x: number, y: number, progress: number): void {
    const radius = 10 + progress * 30;
    const alpha = 1 - progress;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(251, 146, 60, ${alpha * 0.6})`;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.6, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(254, 240, 138, ${alpha})`;
    ctx.fill();
}

export function drawPhaserBeam(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    alpha: number
): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#3b82f6';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
}
