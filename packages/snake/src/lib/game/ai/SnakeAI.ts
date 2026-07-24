import { normalizeAngle } from 'multiplayer-framework/shared';
import type { SnakeState } from '$lib/game/entities/gameTypes';
import { getAiConfig } from './aiDifficultyConfig';
import { getStateRng, persistRngState } from './stateRng';

function angleDiff(from: number, to: number): number {
    return normalizeAngle(to - from);
}

/** AI applies discrete turn actions by mutating heading when it decides to turn. */
export function processSnakeAI(state: SnakeState): void {
    if (state.phase !== 'playing') return;

    const rng = getStateRng(state);
    const thickness = state.gameplaySettings.snakeThickness;
    const turnRad = (state.gameplaySettings.turnAngleDegrees * Math.PI) / 180;
    const wrap = state.gameplaySettings.wrapBoard;
    const w = state.arenaWidth;
    const h = state.arenaHeight;

    for (const player of state.players) {
        if (!player.isAI) continue;
        const snake = state.snakes[player.slotIndex];
        if (!snake?.alive) continue;

        const config = getAiConfig(player.difficulty ?? 'easy');
        const head = snake.path[0]!;
        const look = config.lookAheadWidths * thickness;
        const aheadX = head.x + Math.cos(snake.heading) * look;
        const aheadY = head.y + Math.sin(snake.heading) * look;

        let wantTurn: -1 | 1 | 0 = 0;

        if (!wrap && (aheadX < thickness || aheadX > w - thickness || aheadY < thickness || aheadY > h - thickness)) {
            // Turn toward center
            const toCenter = Math.atan2(h / 2 - head.y, w / 2 - head.x);
            const diff = angleDiff(snake.heading, toCenter);
            wantTurn = diff > 0 ? 1 : -1;
        } else if (state.foods.length > 0) {
            let nearest = state.foods[0]!;
            let best = Infinity;
            for (const food of state.foods) {
                const d = Math.hypot(food.x - head.x, food.y - head.y);
                if (d < best) {
                    best = d;
                    nearest = food;
                }
            }
            const toFood = Math.atan2(nearest.y - head.y, nearest.x - head.x);
            const diff = angleDiff(snake.heading, toFood);
            if (Math.abs(diff) > turnRad * 0.4) {
                wantTurn = diff > 0 ? 1 : -1;
            }
        }

        if (wantTurn !== 0 && rng.chance(config.turnChance)) {
            snake.heading += wantTurn * turnRad;
        } else if (rng.chance(config.noiseChance)) {
            snake.heading += (rng.next() < 0.5 ? -1 : 1) * turnRad;
        }
    }

    persistRngState(state, rng);
}
