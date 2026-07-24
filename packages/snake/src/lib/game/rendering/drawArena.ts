import type { SnakeState } from '$lib/game/entities/gameTypes';
import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';

function drawSnake(
    ctx: CanvasRenderingContext2D,
    path: { x: number; y: number }[],
    thickness: number,
    color: string,
    alpha: number
): void {
    if (path.length < 2) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(path[0]!.x, path[0]!.y);
    for (let i = 1; i < path.length; i++) {
        ctx.lineTo(path[i]!.x, path[i]!.y);
    }
    ctx.stroke();

    // Head
    const head = path[0]!;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(head.x, head.y, thickness / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawFood(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    thickness: number,
    kind: 'apple' | 'rat'
): void {
    const r = thickness / 2;
    ctx.save();
    if (kind === 'apple') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(x - 1, y - r - 3, 2, 4);
    } else {
        ctx.fillStyle = '#a3a3a3';
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.1, r * 0.75, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#525252';
        ctx.beginPath();
        ctx.arc(x + r * 0.5, y - r * 0.2, r * 0.25, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

export function drawArena(
    ctx: CanvasRenderingContext2D,
    state: SnakeState,
    overlayText: string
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
        drawFood(ctx, food.x, food.y, thickness, food.kind);
    }

    const fadeMax = SNAKE_CONSTANTS.FADE_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ;
    for (const player of state.players) {
        const snake = state.snakes[player.slotIndex];
        if (!snake) continue;
        if (!snake.alive && snake.fadeTicksRemaining <= 0) continue;
        const alpha = snake.alive ? 1 : Math.max(0, snake.fadeTicksRemaining / fadeMax);
        drawSnake(ctx, snake.path, thickness, player.color, alpha);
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
