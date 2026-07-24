import type { AiDifficulty } from '$lib/game/entities/gameTypes';

export interface AiConfig {
    /** Probability of issuing a turn this tick when correction needed. */
    turnChance: number;
    /** How often to pick a random turn (noise). */
    noiseChance: number;
    /** Lookahead distance in widths for wall avoidance. */
    lookAheadWidths: number;
}

const CONFIGS: Record<AiDifficulty, AiConfig> = {
    easy: {
        turnChance: 0.15,
        noiseChance: 0.08,
        lookAheadWidths: 3
    },
    medium: {
        turnChance: 0.35,
        noiseChance: 0.03,
        lookAheadWidths: 5
    },
    hard: {
        turnChance: 0.55,
        noiseChance: 0.01,
        lookAheadWidths: 8
    }
};

export function getAiConfig(difficulty: AiDifficulty): AiConfig {
    return CONFIGS[difficulty];
}
