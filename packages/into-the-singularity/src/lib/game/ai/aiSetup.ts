import type { PlayerSetup } from '$lib/game/types';
import { INDUSTRY_IDS, LOCATION_IDS, STARTING_TIER_IDS } from '$lib/game/constants';

function pick<T>(arr: T[]): T {
    return arr[Math.floor(Math.random() * arr.length)];
}

export function getRandomAISetup(companyName: string): PlayerSetup {
    return {
        companyName,
        industry: pick(INDUSTRY_IDS),
        location: pick(LOCATION_IDS),
        startingTier: pick(STARTING_TIER_IDS)
    };
}
