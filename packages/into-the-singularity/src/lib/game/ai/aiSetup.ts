import type { Industry, Location, PlayerSetup, StartingTier } from '$lib/game/types';
import { INDUSTRIES, LOCATIONS, STARTING_TIERS } from '$lib/game/constants';

const INDUSTRY_OPTIONS: Industry[] = Object.keys(INDUSTRIES) as Industry[];
const LOCATION_OPTIONS: Location[] = Object.keys(LOCATIONS) as Location[];
const TIER_OPTIONS: StartingTier[] = Object.keys(STARTING_TIERS) as StartingTier[];

function pick<T>(arr: T[]): T {
    return arr[Math.floor(Math.random() * arr.length)];
}

export function getRandomAISetup(companyName: string): PlayerSetup {
    return {
        companyName,
        industry: pick(INDUSTRY_OPTIONS),
        location: pick(LOCATION_OPTIONS),
        startingTier: pick(TIER_OPTIONS)
    };
}
