import type { AiDifficulty } from '#lib/game/entities/gameTypes.js';

export interface AiDifficultyConfig {
    /** Seconds on the match clock before the AI may launch attack waves. */
    attackDelaySec: number;
    /** Army size that triggers an attack wave. */
    attackWaveSize: number;
    /** Seconds between AI decision passes. */
    decisionIntervalSec: number;
    /** Max extractors the AI expands to. */
    maxExtractors: number;
    /** Max power plants the AI expands to. */
    maxPowerPlants: number;
    /** Max factories. */
    maxFactories: number;
    /** Whether the AI researches upgrades. */
    usesResearch: boolean;
    /** Fraction of the wave kept home as defenders. */
    defenderFraction: number;
}

const AI_CONFIGS: Record<AiDifficulty, AiDifficultyConfig> = {
    weak: {
        attackDelaySec: 200,
        attackWaveSize: 4,
        decisionIntervalSec: 8,
        maxExtractors: 2,
        maxPowerPlants: 1,
        maxFactories: 1,
        usesResearch: false,
        defenderFraction: 0.8
    },
    easy: {
        attackDelaySec: 90,
        attackWaveSize: 8,
        decisionIntervalSec: 4,
        maxExtractors: 4,
        maxPowerPlants: 5,
        maxFactories: 1,
        usesResearch: false,
        defenderFraction: 0.6
    },
    medium: {
        attackDelaySec: 45,
        attackWaveSize: 12,
        decisionIntervalSec: 2,
        maxExtractors: 7,
        maxPowerPlants: 99,
        maxFactories: 2,
        usesResearch: true,
        defenderFraction: 0.3
    },
    hard: {
        attackDelaySec: 0,
        attackWaveSize: 16,
        decisionIntervalSec: 1,
        maxExtractors: 10,
        maxPowerPlants: 99,
        maxFactories: 4,
        usesResearch: true,
        defenderFraction: 0.2
    }
};

export function getAiConfig(difficulty: AiDifficulty): AiDifficultyConfig {
    return AI_CONFIGS[difficulty];
}
