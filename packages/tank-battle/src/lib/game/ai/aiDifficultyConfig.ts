import type { AiDifficulty } from '#lib/game/entities/gameTypes.js';

export interface AiConfig {
    aimThreshold: number;
    fireThreshold: number;
    thrustChance: number;
    fireChance: number;
}

const CONFIGS: Record<AiDifficulty, AiConfig> = {
    easy: {
        aimThreshold: 0.4,
        fireThreshold: 0.35,
        thrustChance: 0.3,
        fireChance: 0.15
    },
    medium: {
        aimThreshold: 0.2,
        fireThreshold: 0.15,
        thrustChance: 0.6,
        fireChance: 0.35
    },
    hard: {
        aimThreshold: 0.08,
        fireThreshold: 0.06,
        thrustChance: 0.75,
        fireChance: 0.5
    }
};

export function getAiConfig(difficulty: AiDifficulty): AiConfig {
    return CONFIGS[difficulty];
}
