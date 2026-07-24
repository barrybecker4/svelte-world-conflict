import type { AiDifficulty } from '$lib/game/entities/gameTypes';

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
}

const CONFIGS: Record<AiDifficulty, AiConfig> = {
    easy: {
        minTicksBetweenTurns: 18,
        lookAheadWidths: 6,
        clearanceWidths: 1.2,
        foodBias: 0.35,
        noiseChance: 0.01
    },
    medium: {
        minTicksBetweenTurns: 12,
        lookAheadWidths: 8,
        clearanceWidths: 1.4,
        foodBias: 0.55,
        noiseChance: 0.004
    },
    hard: {
        minTicksBetweenTurns: 8,
        lookAheadWidths: 11,
        clearanceWidths: 1.6,
        foodBias: 0.7,
        noiseChance: 0.001
    }
};

export function getAiConfig(difficulty: AiDifficulty): AiConfig {
    return CONFIGS[difficulty];
}
