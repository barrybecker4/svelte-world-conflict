import type { ShipState } from '$lib/game/entities/gameTypes';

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
