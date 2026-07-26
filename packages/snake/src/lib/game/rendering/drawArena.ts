import type { FoodKind } from '$lib/game/constants/gameConstants';
import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
import { getPlayerGlow } from '$lib/game/constants/playerConfigs';
import type { Point, SnakeState } from '$lib/game/entities/gameTypes';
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
            // Bright bloom behind the eye so it pops against the body
            ctx.save();
            ctx.shadowColor = 'rgba(255, 255, 255, 0.95)';
            ctx.shadowBlur = Math.max(4, r * 0.85);
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.ellipse(ex, ey, eyeRx, eyeRy, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // Crisp white sclera on top of the bloom
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.ellipse(ex, ey, eyeRx, eyeRy, 0, 0, Math.PI * 2);
            ctx.fill();

            // Thin glow-colored rim for color identity
            ctx.strokeStyle = options.glow;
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

            // Specular highlight — sells the “bright” look
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(px - pupilR * 0.35, ey - pupilR * 0.4, pupilR * 0.38, 0, Math.PI * 2);
            ctx.fill();
        } else {
            // Quieter eyes so the local pair reads as brighter by contrast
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
    }

    ctx.restore();
}

function drawSnake(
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
        // Soft outer bloom so the local trail reads at a glance
        ctx.save();
        ctx.globalAlpha = alpha * 0.35;
        ctx.shadowColor = glow;
        ctx.shadowBlur = thickness * 1.35;
        strokeSnakePath(ctx, path, thickness * 1.15, glow);
        ctx.restore();
    }

    strokeSnakePath(ctx, path, thickness, color);

    // Head disc + face (path[0] is the live tip)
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

function drawApple(ctx: CanvasRenderingContext2D, x: number, y: number, thickness: number): void {
    const r = thickness / 2;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(x - 1, y - r - 3, 2, 4);
    ctx.strokeStyle = '#166534';
    ctx.lineWidth = Math.max(1, r * 0.15);
    ctx.beginPath();
    ctx.moveTo(x + 1, y - r - 1);
    ctx.quadraticCurveTo(x + r * 0.55, y - r - 2, x + r * 0.45, y - r * 0.55);
    ctx.stroke();
}

function drawRat(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    thickness: number,
    timeMs: number,
    foodId: number
): void {
    const r = thickness / 2;
    const phase = foodId * 1.7;
    const t = timeMs / 1000;
    const breathe = 1 + Math.sin(t * 3.2 + phase) * 0.04;
    const bob = Math.sin(t * 2.4 + phase) * r * 0.08;
    const tailWag = Math.sin(t * 5.5 + phase) * 0.45;
    const noseSniff = Math.sin(t * 7 + phase) * r * 0.06;
    const earTwitch = Math.sin(t * 1.3 + phase) > 0.92 ? -0.25 : 0;
    const faceRight = foodId % 2 === 0 ? 1 : -1;

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(faceRight * breathe, breathe);

    // Soft shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.55, r * 0.95, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tail (behind body)
    ctx.strokeStyle = '#9a6b4f';
    ctx.lineWidth = Math.max(1.2, r * 0.22);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, r * 0.05);
    ctx.bezierCurveTo(
        -r * 1.35,
        r * 0.15 + Math.sin(tailWag) * r * 0.2,
        -r * 1.7,
        -r * 0.35 + Math.cos(tailWag) * r * 0.25,
        -r * 2.05,
        -r * 0.1 + Math.sin(tailWag * 1.4) * r * 0.35
    );
    ctx.stroke();

    // Hind leg
    ctx.fillStyle = '#6b4f3a';
    ctx.beginPath();
    ctx.ellipse(-r * 0.45, r * 0.35, r * 0.28, r * 0.18, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Body
    const bodyGrad = ctx.createRadialGradient(-r * 0.1, -r * 0.15, r * 0.1, 0, 0, r * 1.2);
    bodyGrad.addColorStop(0, '#b08968');
    bodyGrad.addColorStop(1, '#7a563c');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.95, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    // Belly
    ctx.fillStyle = '#d6b48a';
    ctx.beginPath();
    ctx.ellipse(r * 0.05, r * 0.18, r * 0.55, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    // Front paw
    ctx.fillStyle = '#6b4f3a';
    ctx.beginPath();
    ctx.ellipse(r * 0.45, r * 0.38, r * 0.2, r * 0.14, 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = '#8b6346';
    ctx.beginPath();
    ctx.ellipse(r * 0.7, -r * 0.05, r * 0.52, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ears
    ctx.save();
    ctx.translate(r * 0.55, -r * 0.45);
    ctx.rotate(earTwitch);
    ctx.fillStyle = '#8b6346';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.22, r * 0.26, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8a0a0';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.02, r * 0.12, r * 0.14, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#8b6346';
    ctx.beginPath();
    ctx.ellipse(r * 0.85, -r * 0.4, r * 0.18, r * 0.22, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8a0a0';
    ctx.beginPath();
    ctx.ellipse(r * 0.85, -r * 0.38, r * 0.1, r * 0.12, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Eye
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(r * 0.85, -r * 0.12, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fafaf9';
    ctx.beginPath();
    ctx.arc(r * 0.88, -r * 0.15, r * 0.035, 0, Math.PI * 2);
    ctx.fill();

    // Snout + nose
    ctx.fillStyle = '#c4a484';
    ctx.beginPath();
    ctx.ellipse(r * 1.05 + noseSniff, r * 0.05, r * 0.28, r * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.ellipse(r * 1.25 + noseSniff, r * 0.02, r * 0.1, r * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();

    // Whiskers
    ctx.strokeStyle = 'rgba(245, 245, 244, 0.75)';
    ctx.lineWidth = Math.max(0.8, r * 0.06);
    const wBaseX = r * 1.05 + noseSniff;
    const wBaseY = r * 0.08;
    for (const [dx, dy] of [
        [r * 0.55, -r * 0.18],
        [r * 0.6, 0],
        [r * 0.55, r * 0.16],
        [-r * 0.2, -r * 0.12],
        [-r * 0.25, 0.02],
        [-r * 0.2, r * 0.12]
    ] as const) {
        ctx.beginPath();
        ctx.moveTo(wBaseX, wBaseY);
        ctx.lineTo(wBaseX + dx, wBaseY + dy + Math.sin(t * 6 + phase + dy) * r * 0.04);
        ctx.stroke();
    }

    ctx.restore();
}

function drawFood(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    thickness: number,
    kind: FoodKind,
    timeMs: number,
    foodId: number
): void {
    ctx.save();
    if (kind === 'apple') {
        drawApple(ctx, x, y, thickness);
    } else {
        drawRat(ctx, x, y, thickness, timeMs, foodId);
    }
    ctx.restore();
}

export function drawArena(
    ctx: CanvasRenderingContext2D,
    state: SnakeState,
    overlayText: string,
    timeMs: number = 0,
    localSlotIndex: number | null = null
): void {
    const w = state.arenaWidth;
    const h = state.arenaHeight;
    const thickness = state.gameplaySettings.snakeThickness;

    ctx.clearRect(0, 0, w, h);

    // Background
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#14532d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle grid
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.06)';
    ctx.lineWidth = 1;
    const grid = 40;
    for (let x = 0; x <= w; x += grid) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
    }
    for (let y = 0; y <= h; y += grid) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
    }

    if (!state.gameplaySettings.wrapBoard) {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = Math.max(4, thickness * 0.4);
        ctx.strokeRect(2, 2, w - 4, h - 4);
    }

    for (const food of state.foods) {
        drawFood(ctx, food.x, food.y, thickness, food.kind, timeMs, food.id);
    }

    const fadeMax = SNAKE_CONSTANTS.FADE_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ;
    const others = state.players.filter(p => p.slotIndex !== localSlotIndex);
    const local = state.players.find(p => p.slotIndex === localSlotIndex);
    // Local last so its glow sits above other trails
    for (const player of [...others, ...(local ? [local] : [])]) {
        const snake = state.snakes[player.slotIndex];
        if (!snake) continue;
        if (!snake.alive && snake.fadeTicksRemaining <= 0) continue;
        const alpha = snake.alive ? 1 : Math.max(0, snake.fadeTicksRemaining / fadeMax);
        const highlight = localSlotIndex !== null && player.slotIndex === localSlotIndex;
        drawSnake(ctx, snake.path, thickness, player.color, alpha, {
            highlight,
            glow: getPlayerGlow(player.slotIndex),
            heading: snake.heading
        });
    }

    if (overlayText) {
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#f8fafc';
        ctx.font = `bold ${Math.floor(Math.min(w, h) / 6)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(overlayText, w / 2, h / 2);
        ctx.restore();
    }
}
