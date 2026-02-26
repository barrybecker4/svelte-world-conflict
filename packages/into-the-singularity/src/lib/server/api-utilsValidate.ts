/**
 * Validation helpers for API routes (game config, player setup).
 */

import type { GameConfiguration, PlayerSetup } from '$lib/game/types';
import { END_YEAR_OPTIONS } from '$lib/game/constants';

/**
 * Validate game configuration
 */
export function validateGameConfig(config: unknown): { valid: boolean; error?: string } {
    if (!config || typeof config !== 'object') {
        return { valid: false, error: 'Game configuration is required' };
    }

    const gameConfig = config as Partial<GameConfiguration>;

    if (typeof gameConfig.maxPlayers !== 'number' || gameConfig.maxPlayers < 2 || gameConfig.maxPlayers > 100) {
        return { valid: false, error: 'Max players must be between 2 and 100' };
    }

    const maxPlayers = gameConfig.maxPlayers;
    if (typeof gameConfig.aiPlayerCount !== 'number' || gameConfig.aiPlayerCount < 0 || gameConfig.aiPlayerCount >= maxPlayers) {
        return { valid: false, error: 'AI player count must be between 0 and (maxPlayers - 1)' };
    }

    if (typeof gameConfig.baseTimeRate !== 'number' || gameConfig.baseTimeRate < 0 || gameConfig.baseTimeRate > 10) {
        return { valid: false, error: 'Base time rate must be between 0 and 10' };
    }

    const endCondition = gameConfig.endCondition;
    if (!endCondition || typeof endCondition !== 'object') {
        return { valid: false, error: 'End condition is required' };
    }

    const endConditionTyped = endCondition as { type: string; year?: number };
    if (endConditionTyped.type === 'endYear') {
        const year = endConditionTyped.year;
        const endYearOptions = END_YEAR_OPTIONS as readonly number[];
        const isValidYear = typeof year === 'number' && endYearOptions.indexOf(year) !== -1;
        if (!isValidYear) {
            const allowedYears = END_YEAR_OPTIONS.join(', ');
            return { valid: false, error: `End year must be one of ${allowedYears}` };
        }
    }

    const POLICY_VOTE_MS_MIN = 0;
    const POLICY_VOTE_MS_MAX = 5 * 60 * 1000;
    const POLICY_VOTE_MS_STEP = 30 * 1000;
    const policyVoteTimeoutMs = gameConfig.policyVoteTimeoutMs;
    if (policyVoteTimeoutMs !== undefined) {
        const isValidPolicyTimeout =
            typeof policyVoteTimeoutMs === 'number' &&
            policyVoteTimeoutMs >= POLICY_VOTE_MS_MIN &&
            policyVoteTimeoutMs <= POLICY_VOTE_MS_MAX &&
            (policyVoteTimeoutMs === 0 || (policyVoteTimeoutMs - POLICY_VOTE_MS_MIN) % POLICY_VOTE_MS_STEP === 0);
        if (!isValidPolicyTimeout) {
            return {
                valid: false,
                error: 'Policy vote timeout must be 0 (no vote) or between 30s and 5m in 30s steps'
            };
        }
    }

    return { valid: true };
}

/**
 * Validate player setup
 */
export function validatePlayerSetup(setup: unknown): { valid: boolean; error?: string } {
    if (!setup || typeof setup !== 'object') {
        return { valid: false, error: 'Player setup is required' };
    }

    const playerSetup = setup as Partial<PlayerSetup>;

    if (!playerSetup.companyName || typeof playerSetup.companyName !== 'string') {
        return { valid: false, error: 'Company name is required' };
    }

    const validIndustries = [
        'ai_ml',
        'robotics',
        'biotech',
        'energy',
        'finance',
        'semiconductors',
        'consumer_tech',
        'defense'
    ];
    if (!playerSetup.industry || !validIndustries.includes(playerSetup.industry)) {
        return { valid: false, error: 'Invalid industry' };
    }

    const validLocations = [
        'san_francisco',
        'austin',
        'new_york',
        'shenzhen',
        'london',
        'singapore',
        'berlin',
        'dubai'
    ];
    if (!playerSetup.location || !validLocations.includes(playerSetup.location)) {
        return { valid: false, error: 'Invalid location' };
    }

    const validTiers = ['seed', 'seriesA', 'established'];
    if (!playerSetup.startingTier || !validTiers.includes(playerSetup.startingTier)) {
        return { valid: false, error: 'Invalid starting tier' };
    }

    return { valid: true };
}
