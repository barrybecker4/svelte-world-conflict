import type { AiDifficulty, Player, SnakeState } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import { normalizeAngle } from 'multiplayer-framework/shared';

export const humanAndBot = (difficulty: AiDifficulty = 'medium'): Player[] => [
    { slotIndex: 0, name: 'Human', color: '#f00', isAI: false },
    { slotIndex: 1, name: 'Bot', color: '#0f0', isAI: true, difficulty }
];

export function playingState(
    gameId: string,
    opts: {
        difficulty?: AiDifficulty;
        turnAngleDegrees?: number;
        wrapBoard?: boolean;
        snakeThickness?: number;
        boardPreset?: 'small' | 'medium' | 'large';
        players?: Player[];
        foodCount?: number;
    } = {}
): SnakeState {
    const state = createInitialState(gameId, opts.players ?? humanAndBot(opts.difficulty ?? 'hard'), {
        boardPreset: opts.boardPreset ?? 'small',
        turnAngleDegrees: opts.turnAngleDegrees ?? 90,
        snakeThickness: opts.snakeThickness ?? 10,
        wrapBoard: opts.wrapBoard ?? false,
        totalRounds: 1,
        foodCount: opts.foodCount ?? 1
    });
    state.phase = 'playing';
    state.countdownTicksRemaining = 0;
    state.foods = [];
    return state;
}

export function placeBot(
    state: SnakeState,
    slot: number,
    opts: { x: number; y: number; heading: number; path?: { x: number; y: number }[]; length?: number }
): void {
    const snake = state.snakes[slot]!;
    snake.heading = opts.heading;
    snake.alive = true;
    snake.path = opts.path ?? [
        { x: opts.x, y: opts.y },
        { x: opts.x - Math.cos(opts.heading) * 40, y: opts.y - Math.sin(opts.heading) * 40 }
    ];
    if (opts.length != null) snake.length = opts.length;
}

export function headingDelta(from: number, to: number): number {
    return normalizeAngle(to - from);
}
