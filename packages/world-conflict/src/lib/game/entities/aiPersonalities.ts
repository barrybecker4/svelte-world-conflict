import { TEMPLE_UPGRADES_BY_NAME } from '$lib/game/constants/templeUpgradeDefinitions';
import type { AiPersonalityData } from '$lib/game/entities/AiPersonality';

export interface AiLevelConfig {
    value: number;
    difficulty: AiDifficulty;
    aggressionFactor: number;
    patienceFactor: number;
}

/**
 * AI Difficulty levels as string enum (for display and API)
 */
export enum AiDifficulty {
    NICE = 'Nice',
    RUDE = 'Rude',
    MEAN = 'Mean',
    EVIL = 'Evil'
}

export const AI_LEVELS = {
    NICE: { value: 0, difficulty: AiDifficulty.NICE, aggressionFactor: 0.6, patienceFactor: 1.2 },
    RUDE: { value: 1, difficulty: AiDifficulty.RUDE, aggressionFactor: 0.75, patienceFactor: 1.0 },
    MEAN: { value: 2, difficulty: AiDifficulty.MEAN, aggressionFactor: 0.9, patienceFactor: 0.8 },
    EVIL: { value: 3, difficulty: AiDifficulty.EVIL, aggressionFactor: 1.1, patienceFactor: 0.6 }
} as const satisfies Record<string, AiLevelConfig>;

export type AiLevel = (typeof AI_LEVELS)[keyof typeof AI_LEVELS];

const AI_LEVEL_BY_VALUE: AiLevel[] = [
    AI_LEVELS.NICE,
    AI_LEVELS.RUDE,
    AI_LEVELS.MEAN,
    AI_LEVELS.EVIL
];

export function getAiLevelByValue(value: number): AiLevel {
    return AI_LEVEL_BY_VALUE[value] ?? AI_LEVELS.RUDE;
}

/**
 * Array of all available AI difficulty options
 * Use this for dropdowns and validation
 */
export const AI_DIFFICULTY_OPTIONS = [
    AiDifficulty.NICE,
    AiDifficulty.RUDE,
    AiDifficulty.MEAN,
    AiDifficulty.EVIL
] as const;

export type AiDifficultyType = (typeof AI_DIFFICULTY_OPTIONS)[number];

/**
 * Resolve AI level from a player's personality name (for per-player evaluation in minimax)
 */
export function getAiLevelFromPersonality(personalityName: string | undefined): AiLevel {
    if (!personalityName) return AI_LEVELS.RUDE;
    const p = AI_PERSONALITIES.find(x => x.name === personalityName);
    return (p?.level as AiLevel) ?? AI_LEVELS.RUDE;
}

export const AI_PERSONALITIES: AiPersonalityData[] = [
    {
        name: 'Defender',
        soldierEagerness: 0.35,
        upgradePreference: [
            TEMPLE_UPGRADES_BY_NAME.EARTH.index,
            TEMPLE_UPGRADES_BY_NAME.WATER.index,
            TEMPLE_UPGRADES_BY_NAME.FIRE.index
        ],
        level: AI_LEVELS.NICE
    },
    {
        name: 'Economist',
        soldierEagerness: 0.3,
        upgradePreference: [
            TEMPLE_UPGRADES_BY_NAME.WATER.index,
            TEMPLE_UPGRADES_BY_NAME.AIR.index,
            TEMPLE_UPGRADES_BY_NAME.EARTH.index
        ],
        level: AI_LEVELS.RUDE
    },
    {
        name: 'Aggressor',
        soldierEagerness: 0.8,
        upgradePreference: [
            TEMPLE_UPGRADES_BY_NAME.FIRE.index,
            TEMPLE_UPGRADES_BY_NAME.AIR.index,
            TEMPLE_UPGRADES_BY_NAME.WATER.index
        ],
        level: AI_LEVELS.MEAN
    },
    {
        name: 'Berserker',
        soldierEagerness: 1.0,
        upgradePreference: [
            TEMPLE_UPGRADES_BY_NAME.FIRE.index,
            TEMPLE_UPGRADES_BY_NAME.AIR.index,
            TEMPLE_UPGRADES_BY_NAME.FIRE.index
        ],
        level: AI_LEVELS.EVIL
    }
] as const;
