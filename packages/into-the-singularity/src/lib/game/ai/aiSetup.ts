import type { AiCompanyPreset, AiDifficulty, Industry, PlayerSetup, StartingTier } from '#lib/game/types.js';
import { INDUSTRY_IDS, LOCATION_IDS, STARTING_TIER_IDS } from '#lib/game/constants/index.js';
import { AI_COMPANY_PRESET_INITIALIZATION } from './shared/companyPresetInitialization';

const HARD_PREFERRED_INDUSTRIES: Industry[] = ['ai_ml', 'semiconductors', 'biotech'];
const MEDIUM_OR_LARGER_TIERS: StartingTier[] = ['medium', 'large'];

function pick<T>(arr: T[]): T {
    return arr[Math.floor(Math.random() * arr.length)];
}

export function getRandomAISetup(
    companyName: string,
    difficulty: AiDifficulty = 'medium',
    preset?: AiCompanyPreset
): PlayerSetup {
    if (preset) {
        const profile = AI_COMPANY_PRESET_INITIALIZATION[preset];
        return {
            companyName,
            industry: profile.industry,
            location: profile.location,
            startingTier: profile.startingTier
        };
    }

    if (difficulty === 'hard') {
        return {
            companyName,
            industry: Math.random() < 0.65 ? pick(HARD_PREFERRED_INDUSTRIES) : pick(INDUSTRY_IDS),
            location: pick(LOCATION_IDS),
            startingTier: Math.random() < 0.55 ? pick(MEDIUM_OR_LARGER_TIERS) : pick(STARTING_TIER_IDS)
        };
    }

    return {
        companyName,
        industry: pick(INDUSTRY_IDS),
        location: pick(LOCATION_IDS),
        startingTier: pick(STARTING_TIER_IDS)
    };
}
