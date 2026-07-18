import type { AiDifficulty } from '$lib/game/entities/gameTypes';

export interface AiDifficultyConfig {
    /** Multiplier on income (cheat factor; 1 = honest). */
    incomeMultiplier: number;
    /** Army size that triggers an attack wave. */
    attackWaveSize: number;
    /** Seconds between AI decision passes. */
    decisionIntervalSec: number;
    /** Max extractors the AI expands to. */
    maxExtractors: number;
    /** Max factories. */
    maxFactories: number;
    /** Whether the AI researches upgrades. */
    usesResearch: boolean;
    /** Fraction of the wave kept home as defenders. */
    defenderFraction: number;
}

const AI_CONFIGS: Record<AiDifficulty, AiDifficultyConfig> = {
    easy: {
        incomeMultiplier: 0.8,
        attackWaveSize: 8,
        decisionIntervalSec: 4,
        maxExtractors: 4,
        maxFactories: 1,
        usesResearch: false,
        defenderFraction: 0.5
    },
    medium: {
        incomeMultiplier: 1,
        attackWaveSize: 12,
        decisionIntervalSec: 2,
        maxExtractors: 7,
        maxFactories: 2,
        usesResearch: true,
        defenderFraction: 0.3
    },
    hard: {
        incomeMultiplier: 1.35,
        attackWaveSize: 16,
        decisionIntervalSec: 1,
        maxExtractors: 10,
        maxFactories: 3,
        usesResearch: true,
        defenderFraction: 0.2
    }
};

export function getAiConfig(difficulty: AiDifficulty): AiDifficultyConfig {
    return AI_CONFIGS[difficulty];
}
