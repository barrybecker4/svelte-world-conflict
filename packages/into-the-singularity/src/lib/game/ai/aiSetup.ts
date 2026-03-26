import type { AiDifficulty, Industry, PlayerSetup, StartingTier } from '$lib/game/types';
import { INDUSTRY_IDS, LOCATION_IDS, STARTING_TIER_IDS } from '$lib/game/constants';

const HARD_PREFERRED_INDUSTRIES: Industry[] = ['ai_ml', 'semiconductors', 'biotech'];
const MEDIUM_OR_LARGER_TIERS: StartingTier[] = ['medium', 'large'];

function pick<T>(arr: T[]): T {
    return arr[Math.floor(Math.random() * arr.length)];
}

export function getRandomAISetup(companyName: string, difficulty: AiDifficulty = 'medium'): PlayerSetup {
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
