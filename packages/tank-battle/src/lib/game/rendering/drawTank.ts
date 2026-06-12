const HULL_LENGTH = 22;
const HULL_WIDTH = 14;
const HULL_RADIUS = 3;
const TRACK_LENGTH = 22;
const TRACK_WIDTH = 4;
const TRACK_OFFSET = 7;
const TURRET_RADIUS = 5;
const BARREL_START = 5;
const BARREL_END = 18;
const BARREL_HEIGHT = 4;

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

function drawTracks(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    const trackX = -TRACK_LENGTH / 2;
    const trackY = (y: number) => y - TRACK_WIDTH / 2;

    drawRoundedRect(ctx, trackX, trackY(-TRACK_OFFSET), TRACK_LENGTH, TRACK_WIDTH, 2);
    ctx.fill();
    drawRoundedRect(ctx, trackX, trackY(TRACK_OFFSET), TRACK_LENGTH, TRACK_WIDTH, 2);
    ctx.fill();
}

function drawHull(ctx: CanvasRenderingContext2D, color: string, glow: string) {
    const hullX = -HULL_LENGTH / 2;
    const hullY = -HULL_WIDTH / 2;

    ctx.shadowColor = glow;
    ctx.shadowBlur = 12;
    ctx.fillStyle = color;
    drawRoundedRect(ctx, hullX, hullY, HULL_LENGTH, HULL_WIDTH, HULL_RADIUS);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = glow;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, hullX, hullY, HULL_LENGTH, HULL_WIDTH, HULL_RADIUS);
    ctx.stroke();
    ctx.globalAlpha = 1;
}

function drawTurret(ctx: CanvasRenderingContext2D, glow: string) {
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, TURRET_RADIUS, 0, Math.PI * 2);
    ctx.fill();
}

function drawBarrel(ctx: CanvasRenderingContext2D, glow: string) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 8;
    ctx.fillStyle = glow;
    ctx.fillRect(BARREL_START, -BARREL_HEIGHT / 2, BARREL_END - BARREL_START, BARREL_HEIGHT);
    ctx.shadowBlur = 0;
}

export function drawTank(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    color: string,
    glow: string
) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    drawTracks(ctx);
    drawHull(ctx, color, glow);
    drawTurret(ctx, glow);
    drawBarrel(ctx, glow);

    ctx.restore();
}
