import { getPlayerGlow } from '$lib/game/constants/playerConfigs';
import type { SnakeState } from '$lib/game/entities/gameTypes';
import { drawSnake } from '$lib/game/rendering/snake/drawSnake';
import { snakeDrawAlpha } from '$lib/game/rendering/arena/snakeDrawAlpha';

/** Local snake last so it paints on top; skip fully faded corpses. */
export function playersInDrawOrder(
    state: SnakeState,
    localSlotIndex: number | null
): SnakeState['players'] {
    const others = state.players.filter(p => p.slotIndex !== localSlotIndex);
    const local = state.players.find(p => p.slotIndex === localSlotIndex);
    return [...others, ...(local ? [local] : [])];
}

export function drawSnakes(
    ctx: CanvasRenderingContext2D,
    state: SnakeState,
    thickness: number,
    localSlotIndex: number | null
): void {
    for (const player of playersInDrawOrder(state, localSlotIndex)) {
        const snake = state.snakes[player.slotIndex];
        if (!snake) continue;
        if (!snake.alive && snake.fadeTicksRemaining <= 0) continue;
        const alpha = snakeDrawAlpha(snake.alive, snake.fadeTicksRemaining);
        const highlight = localSlotIndex !== null && player.slotIndex === localSlotIndex;
        drawSnake(ctx, snake.path, thickness, player.color, alpha, {
            highlight,
            glow: getPlayerGlow(player.slotIndex),
            heading: snake.heading
        });
    }
}
