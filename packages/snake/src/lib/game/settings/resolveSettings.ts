import {
    SNAKE_CONSTANTS,
    type BoardPreset,
    type FoodKind,
    type HeadOnMode,
    type SpeedPreset
} from '#lib/game/constants/gameConstants.js';
import type { GameSettings, ResolvedGameplaySettings } from '#lib/game/entities/gameTypes.js';

function clamp(n: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, n));
}

function snap(n: number, min: number, max: number, step: number): number {
    const clamped = clamp(n, min, max);
    const steps = Math.round((clamped - min) / step);
    return Number((min + steps * step).toFixed(4));
}

function pickEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
    return allowed.includes(value as T) ? (value as T) : fallback;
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

function snapSetting(
    value: number | undefined,
    fallback: number,
    range: { min: number; max: number; step: number }
): number {
    return snap(value ?? fallback, range.min, range.max, range.step);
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

const BOARD_PRESETS = ['small', 'medium', 'large', 'custom'] as const satisfies readonly BoardPreset[];
const HEAD_ON_MODES = ['mutual', 'longerWins'] as const satisfies readonly HeadOnMode[];
const FOOD_KINDS = ['apple', 'rat'] as const satisfies readonly FoodKind[];

export function clampGameSettings(partial: Partial<GameSettings> = {}): GameSettings {
    const base = defaultGameSettings();
    const s = SNAKE_CONSTANTS.SETTINGS;
    const custom = SNAKE_CONSTANTS.CUSTOM_BOARD;

    return {
        boardPreset: pickEnum(partial.boardPreset, BOARD_PRESETS, base.boardPreset),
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
        snakeThickness: snapSetting(partial.snakeThickness, base.snakeThickness, s.THICKNESS),
        growthPerFood: snapSetting(partial.growthPerFood, base.growthPerFood, s.GROWTH_PER_FOOD),
        turnAngleDegrees: snapSetting(
            partial.turnAngleDegrees,
            base.turnAngleDegrees,
            s.TURN_ANGLE
        ),
        foodCount: snapSetting(partial.foodCount, base.foodCount, s.FOOD_COUNT),
        foodKind: pickEnum(partial.foodKind, FOOD_KINDS, base.foodKind),
        wrapBoard: typeof partial.wrapBoard === 'boolean' ? partial.wrapBoard : base.wrapBoard,
        headOnMode: pickEnum(partial.headOnMode, HEAD_ON_MODES, base.headOnMode),
        totalRounds: snapSetting(partial.totalRounds, base.totalRounds, s.TOTAL_ROUNDS)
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
