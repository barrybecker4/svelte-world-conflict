import type { AiDifficulty } from '#lib/game/entities/gameTypes.js';

export interface AiConfig {
    /** Minimum ticks between voluntary turns (not emergency avoidance). */
    minTicksBetweenTurns: number;
    /** How far ahead (in snake widths) to probe for danger / food. */
    lookAheadWidths: number;
    /** Extra clearance (widths) treated as unsafe near walls/bodies. */
    clearanceWidths: number;
    /** How strongly to prefer food (0–1); lower = calmer cruising. */
    foodBias: number;
    /** Chance of a random exploratory turn when safe and due for a turn. */
    noiseChance: number;
    /** Heading change (degrees) the arc planner commits to when turning. */
    planHorizonDegrees: number;
    /** Scales directional steering away from other snakes (hard > medium > easy). */
    bodyAwayScale: number;
}

const CONFIGS: Record<AiDifficulty, AiConfig> = {
    easy: {
        minTicksBetweenTurns: 18,
        lookAheadWidths: 6,
        clearanceWidths: 1.2,
        foodBias: 0.35,
        noiseChance: 0.01,
        planHorizonDegrees: 60,
        bodyAwayScale: 0.6
    },
    medium: {
        minTicksBetweenTurns: 12,
        lookAheadWidths: 8,
        clearanceWidths: 1.4,
        foodBias: 0.55,
        noiseChance: 0.004,
        planHorizonDegrees: 90,
        bodyAwayScale: 1.0
    },
    hard: {
        minTicksBetweenTurns: 8,
        lookAheadWidths: 11,
        clearanceWidths: 1.6,
        foodBias: 0.7,
        noiseChance: 0.001,
        planHorizonDegrees: 120,
        bodyAwayScale: 1.75
    }
};

export function getAiConfig(difficulty: AiDifficulty): AiConfig {
    return CONFIGS[difficulty];
}
