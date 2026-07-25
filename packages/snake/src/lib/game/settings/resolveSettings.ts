import {
    SNAKE_CONSTANTS,
    type BoardPreset,
    type FoodKind,
    type HeadOnMode,
    type SpeedPreset
} from '$lib/game/constants/gameConstants';
import type { GameSettings, ResolvedGameplaySettings } from '$lib/game/entities/gameTypes';

function clamp(n: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, n));
}

function snap(n: number, min: number, max: number, step: number): number {
    const clamped = clamp(n, min, max);
    const steps = Math.round((clamped - min) / step);
    return Number((min + steps * step).toFixed(4));
}

const LEGACY_SPEED: Record<SpeedPreset, number> = {
    slow: 2.5,
    normal: 5,
    fast: 8
};

function resolveSpeed(raw: unknown, fallback: number): number {
    const s = SNAKE_CONSTANTS.SETTINGS.SPEED;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
        return snap(raw, s.min, s.max, s.step);
    }
    if (raw === 'slow' || raw === 'normal' || raw === 'fast') {
        return LEGACY_SPEED[raw];
    }
    return fallback;
}

export function defaultGameSettings(): GameSettings {
    const s = SNAKE_CONSTANTS.SETTINGS;
    return {
        boardPreset: SNAKE_CONSTANTS.DEFAULT_BOARD_PRESET,
        speed: s.SPEED.default,
        snakeThickness: s.THICKNESS.default,
        growthPerFood: s.GROWTH_PER_FOOD.default,
        turnAngleDegrees: s.TURN_ANGLE.default,
        foodCount: s.FOOD_COUNT.default,
        foodKind: SNAKE_CONSTANTS.DEFAULT_FOOD_KIND,
        wrapBoard: SNAKE_CONSTANTS.DEFAULT_WRAP,
        headOnMode: SNAKE_CONSTANTS.DEFAULT_HEAD_ON,
        totalRounds: s.TOTAL_ROUNDS.default
    };
}

export function clampGameSettings(partial: Partial<GameSettings> = {}): GameSettings {
    const base = defaultGameSettings();
    const s = SNAKE_CONSTANTS.SETTINGS;
    const custom = SNAKE_CONSTANTS.CUSTOM_BOARD;

    const boardPreset = (
        ['small', 'medium', 'large', 'custom'] as BoardPreset[]
    ).includes(partial.boardPreset as BoardPreset)
        ? (partial.boardPreset as BoardPreset)
        : base.boardPreset;

    const headOnMode = (['mutual', 'longerWins'] as HeadOnMode[]).includes(
        partial.headOnMode as HeadOnMode
    )
        ? (partial.headOnMode as HeadOnMode)
        : base.headOnMode;

    const foodKind = (['apple', 'rat'] as FoodKind[]).includes(partial.foodKind as FoodKind)
        ? (partial.foodKind as FoodKind)
        : base.foodKind;

    return {
        boardPreset,
        boardWidth: snap(
            partial.boardWidth ?? custom.width.default,
            custom.width.min,
            custom.width.max,
            1
        ),
        boardHeight: snap(
            partial.boardHeight ?? custom.height.default,
            custom.height.min,
            custom.height.max,
            1
        ),
        speed: resolveSpeed(partial.speed, base.speed),
        snakeThickness: snap(
            partial.snakeThickness ?? base.snakeThickness,
            s.THICKNESS.min,
            s.THICKNESS.max,
            s.THICKNESS.step
        ),
        growthPerFood: snap(
            partial.growthPerFood ?? base.growthPerFood,
            s.GROWTH_PER_FOOD.min,
            s.GROWTH_PER_FOOD.max,
            s.GROWTH_PER_FOOD.step
        ),
        turnAngleDegrees: snap(
            partial.turnAngleDegrees ?? base.turnAngleDegrees,
            s.TURN_ANGLE.min,
            s.TURN_ANGLE.max,
            s.TURN_ANGLE.step
        ),
        foodCount: snap(
            partial.foodCount ?? base.foodCount,
            s.FOOD_COUNT.min,
            s.FOOD_COUNT.max,
            s.FOOD_COUNT.step
        ),
        foodKind,
        wrapBoard: typeof partial.wrapBoard === 'boolean' ? partial.wrapBoard : base.wrapBoard,
        headOnMode,
        totalRounds: snap(
            partial.totalRounds ?? base.totalRounds,
            s.TOTAL_ROUNDS.min,
            s.TOTAL_ROUNDS.max,
            s.TOTAL_ROUNDS.step
        )
    };
}

export function resolveGameplaySettings(settings: GameSettings): ResolvedGameplaySettings {
    const clamped = clampGameSettings(settings);
    let arenaWidth: number;
    let arenaHeight: number;

    if (clamped.boardPreset === 'custom') {
        arenaWidth = clamped.boardWidth ?? SNAKE_CONSTANTS.CUSTOM_BOARD.width.default;
        arenaHeight = clamped.boardHeight ?? SNAKE_CONSTANTS.CUSTOM_BOARD.height.default;
    } else {
        const preset = SNAKE_CONSTANTS.BOARD_PRESETS[clamped.boardPreset];
        arenaWidth = preset.width;
        arenaHeight = preset.height;
    }

    return {
        boardPreset: clamped.boardPreset,
        arenaWidth,
        arenaHeight,
        speedUnitsPerSec: clamped.speed * clamped.snakeThickness,
        snakeThickness: clamped.snakeThickness,
        growthPerFood: clamped.growthPerFood,
        turnAngleDegrees: clamped.turnAngleDegrees,
        foodCount: clamped.foodCount,
        foodKind: clamped.foodKind,
        wrapBoard: clamped.wrapBoard,
        headOnMode: clamped.headOnMode,
        totalRounds: clamped.totalRounds
    };
}

export function lengthInWidths(length: number, thickness: number): number {
    if (thickness <= 0) return 0;
    return length / thickness;
}
