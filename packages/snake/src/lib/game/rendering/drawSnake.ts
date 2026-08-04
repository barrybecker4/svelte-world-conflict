import type { Point } from '$lib/game/entities/gameTypes';
import { isPathBreak } from '$lib/game/simulation/geometry';

function strokeSnakePath(
    ctx: CanvasRenderingContext2D,
    path: Point[],
    thickness: number,
    color: string
): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    let drawing = false;
    ctx.beginPath();
    for (const p of path) {
        if (isPathBreak(p)) {
            if (drawing) {
                ctx.stroke();
                ctx.beginPath();
                drawing = false;
            }
            continue;
        }
        if (!drawing) {
            ctx.moveTo(p.x, p.y);
            drawing = true;
        } else {
            ctx.lineTo(p.x, p.y);
        }
    }
    if (drawing) ctx.stroke();
}

/** Infer facing when heading is missing (e.g. very short path). */
function headingFromPath(path: Point[], fallback: number): number {
    const head = path.find(p => !isPathBreak(p));
    if (!head) return fallback;
    for (let i = 1; i < path.length; i++) {
        const next = path[i]!;
        if (isPathBreak(next)) continue;
        const dx = head.x - next.x;
        const dy = head.y - next.y;
        if (dx * dx + dy * dy > 0.01) return Math.atan2(dy, dx);
        break;
    }
    return fallback;
}

function drawLocalEye(
    ctx: CanvasRenderingContext2D,
    ex: number,
    ey: number,
    eyeRx: number,
    eyeRy: number,
    glow: string,
    r: number
): void {
    ctx.save();
    ctx.shadowColor = 'rgba(255, 255, 255, 0.95)';
    ctx.shadowBlur = Math.max(4, r * 0.85);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, ey, eyeRx, eyeRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, ey, eyeRx, eyeRy, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = glow;
    ctx.lineWidth = Math.max(1.5, r * 0.12);
    ctx.beginPath();
    ctx.ellipse(ex, ey, eyeRx, eyeRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    const pupilR = Math.min(eyeRx, eyeRy) * 0.42;
    const px = ex + eyeRx * 0.22;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(px, ey, pupilR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px - pupilR * 0.35, ey - pupilR * 0.4, pupilR * 0.38, 0, Math.PI * 2);
    ctx.fill();
}

function drawRemoteEye(
    ctx: CanvasRenderingContext2D,
    ex: number,
    ey: number,
    eyeRx: number,
    eyeRy: number
): void {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
    ctx.beginPath();
    ctx.ellipse(ex, ey, eyeRx, eyeRy, 0, 0, Math.PI * 2);
    ctx.fill();

    const pupilR = Math.min(eyeRx, eyeRy) * 0.48;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.beginPath();
    ctx.arc(ex + eyeRx * 0.2, ey, pupilR, 0, Math.PI * 2);
    ctx.fill();
}

/**
 * Cartoon face oriented along heading (+x = forward after rotate).
 * Local snakes get larger glowing white eyes; others stay muted.
 */
function drawSnakeFace(
    ctx: CanvasRenderingContext2D,
    head: Point,
    heading: number,
    thickness: number,
    options: { local: boolean; glow: string }
): void {
    const r = thickness / 2;
    if (r < 2) return;

    const local = options.local;
    const eyeSpread = r * (local ? 0.44 : 0.36);
    const eyeForward = r * (local ? 0.24 : 0.16);
    const eyeRx = r * (local ? 0.4 : 0.24);
    const eyeRy = r * (local ? 0.46 : 0.28);

    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(heading);

    for (const side of [-1, 1] as const) {
        const ex = eyeForward;
        const ey = side * eyeSpread;
        if (local) {
            drawLocalEye(ctx, ex, ey, eyeRx, eyeRy, options.glow, r);
        } else {
            drawRemoteEye(ctx, ex, ey, eyeRx, eyeRy);
        }
    }

    ctx.restore();
}

export function drawSnake(
    ctx: CanvasRenderingContext2D,
    path: Point[],
    thickness: number,
    color: string,
    alpha: number,
    options?: { highlight?: boolean; glow?: string; heading?: number }
): void {
    if (path.length < 1) return;
    const highlight = options?.highlight === true;
    const glow = options?.glow ?? color;
    const heading = options?.heading ?? headingFromPath(path, 0);

    ctx.save();
    ctx.globalAlpha = alpha;

    if (highlight) {
        ctx.save();
        ctx.globalAlpha = alpha * 0.35;
        ctx.shadowColor = glow;
        ctx.shadowBlur = thickness * 1.35;
        strokeSnakePath(ctx, path, thickness * 1.15, glow);
        ctx.restore();
    }

    strokeSnakePath(ctx, path, thickness, color);

    const head = path.find(p => !isPathBreak(p));
    if (head) {
        const r = thickness / 2;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(head.x, head.y, r, 0, Math.PI * 2);
        ctx.fill();
        drawSnakeFace(ctx, head, heading, thickness, { local: highlight, glow });
    }
    ctx.restore();
}
