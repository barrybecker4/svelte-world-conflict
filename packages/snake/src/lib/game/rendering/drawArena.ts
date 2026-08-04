import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
import { getPlayerGlow } from '$lib/game/constants/playerConfigs';
import type { SnakeState } from '$lib/game/entities/gameTypes';
import { drawFood } from './drawFood';
import { drawSnake } from './drawSnake';

function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#14532d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
}

function drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number): void {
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
}

function drawBorder(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    thickness: number,
    wrapBoard: boolean
): void {
    if (wrapBoard) return;
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = Math.max(4, thickness * 0.4);
    ctx.strokeRect(2, 2, w - 4, h - 4);
}

function drawSnakes(
    ctx: CanvasRenderingContext2D,
    state: SnakeState,
    thickness: number,
    localSlotIndex: number | null
): void {
    const fadeMax = SNAKE_CONSTANTS.FADE_SECONDS * SNAKE_CONSTANTS.TICK_RATE_HZ;
    const others = state.players.filter(p => p.slotIndex !== localSlotIndex);
    const local = state.players.find(p => p.slotIndex === localSlotIndex);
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
}

function drawOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    overlayText: string
): void {
    if (!overlayText) return;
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

export function drawArena(
    ctx: CanvasRenderingContext2D,
    state: SnakeState,
    overlayText: string,
    timeMs: number = 0,
    localSlotIndex: number | null = null
): void {
    const w = state.gameplaySettings.arenaWidth;
    const h = state.gameplaySettings.arenaHeight;
    const thickness = state.gameplaySettings.snakeThickness;

    ctx.clearRect(0, 0, w, h);
    drawBackground(ctx, w, h);
    drawGrid(ctx, w, h);
    drawBorder(ctx, w, h, thickness, state.gameplaySettings.wrapBoard);

    for (const food of state.foods) {
        drawFood(ctx, food.x, food.y, thickness, food.kind, timeMs, food.id);
    }

    drawSnakes(ctx, state, thickness, localSlotIndex);
    drawOverlay(ctx, w, h, overlayText);
}
