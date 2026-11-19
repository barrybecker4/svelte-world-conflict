import { describe, it, expect } from 'vitest';
import {
    BTC_PASSIVE_ADOPTION_DAILY_K_MAX,
    BTC_PASSIVE_ADOPTION_DAILY_K_MIN,
    NEGATIVE_OUTCOME_BIAS_MAX,
    NEGATIVE_OUTCOME_BIAS_MIN,
    POLICY_VOTE_TIMEOUT_MS_MAX,
    POLICY_VOTE_TIMEOUT_MS_STEP,
    STARTING_TIER_IDS
} from '#lib/game/constants/index.js';
import { BLACK_SWAN_MULTIPLIER_MAX } from '#lib/game/constants/config/defaultGameConfig.js';
import {
    validateGameConfig,
    validatePlayerSetup,
    versionConflictResponse,
    getHumanPlayerIds,
    parseValidGameIdParam
} from '../api-utils';
import { VersionConflictError } from '../storage/GameStorage';

describe('validateGameConfig', () => {
    const validConfig = {
        maxPlayers: 4,
        aiPlayerCount: 1,
        baseTimeRate: 1,
        endCondition: { type: 'endYear' as const, year: 2035 }
    };

    it('accepts valid config', () => {
        expect(validateGameConfig(validConfig)).toEqual({ valid: true });
    });

    it('rejects invalid policyScenario', () => {
        expect(validateGameConfig({ ...validConfig, policyScenario: 'not-a-scenario' })).toEqual({
            valid: false,
            error: 'Invalid policy scenario'
        });
    });

    it('accepts known policyScenario', () => {
        expect(validateGameConfig({ ...validConfig, policyScenario: 'pro-crypto' })).toEqual({ valid: true });
    });

    it('rejects non-object config', () => {
        expect(validateGameConfig(null)).toEqual({ valid: false, error: 'Game configuration is required' });
        expect(validateGameConfig(undefined)).toEqual({ valid: false, error: 'Game configuration is required' });
    });

    it('rejects invalid maxPlayers', () => {
        expect(validateGameConfig({ ...validConfig, maxPlayers: 1 })).toEqual({
            valid: false,
            error: 'Max players must be between 2 and 20'
        });
        expect(validateGameConfig({ ...validConfig, maxPlayers: 21 })).toEqual({
            valid: false,
            error: 'Max players must be between 2 and 20'
        });
    });

    it('rejects non-finite numeric values', () => {
        expect(validateGameConfig({ ...validConfig, maxPlayers: Number.NaN })).toEqual({
            valid: false,
            error: 'Max players must be between 2 and 20'
        });
        expect(validateGameConfig({ ...validConfig, aiPlayerCount: Number.NaN })).toEqual({
            valid: false,
            error: 'AI player count must be between 0 and (maxPlayers - 1)'
        });
        expect(validateGameConfig({ ...validConfig, baseTimeRate: Number.POSITIVE_INFINITY })).toEqual({
            valid: false,
            error: 'Base time rate must be between 0 and 10'
        });
    });

    it('rejects invalid aiPlayerCount', () => {
        expect(validateGameConfig({ ...validConfig, aiPlayerCount: -1 })).toEqual({
            valid: false,
            error: 'AI player count must be between 0 and (maxPlayers - 1)'
        });
        expect(validateGameConfig({ ...validConfig, aiPlayerCount: 4 })).toEqual({
            valid: false,
            error: 'AI player count must be between 0 and (maxPlayers - 1)'
        });
    });

    it('rejects invalid baseTimeRate', () => {
        expect(validateGameConfig({ ...validConfig, baseTimeRate: -1 })).toEqual({
            valid: false,
            error: 'Base time rate must be between 0 and 10'
        });
        expect(validateGameConfig({ ...validConfig, baseTimeRate: 11 })).toEqual({
            valid: false,
            error: 'Base time rate must be between 0 and 10'
        });
    });

    it('accepts omitted maxTimeRate and rejects invalid discrete values', () => {
        expect(validateGameConfig(validConfig)).toEqual({ valid: true });
        expect(validateGameConfig({ ...validConfig, maxTimeRate: 30 })).toEqual({ valid: true });
        expect(validateGameConfig({ ...validConfig, maxTimeRate: 15 })).toEqual({
            valid: false,
            error: 'maxTimeRate must be 10, 20, 30, 40, or 50 (game-days per real second)'
        });
    });

    it('rejects missing end condition', () => {
        expect(validateGameConfig({ ...validConfig, endCondition: undefined })).toEqual({
            valid: false,
            error: 'End condition is required'
        });
    });

    it('rejects invalid end year', () => {
        expect(validateGameConfig({ ...validConfig, endCondition: { type: 'endYear', year: 1999 } })).toEqual({
            valid: false,
            error: 'End year must be one of 2028, 2030, 2035, 2040, 2045, 2050'
        });
    });

    it('rejects invalid end condition types', () => {
        expect(validateGameConfig({ ...validConfig, endCondition: { type: 'never' } })).toEqual({
            valid: false,
            error: 'End condition type must be "any" or "endYear"'
        });
    });

    it('validates policy vote timeout bounds and step size', () => {
        expect(validateGameConfig({ ...validConfig, policyVoteTimeoutMs: 0 })).toEqual({ valid: true });
        expect(validateGameConfig({ ...validConfig, policyVoteTimeoutMs: POLICY_VOTE_TIMEOUT_MS_MAX })).toEqual({
            valid: true
        });
        expect(validateGameConfig({ ...validConfig, policyVoteTimeoutMs: POLICY_VOTE_TIMEOUT_MS_STEP - 1 })).toEqual({
            valid: false,
            error: 'Policy vote timeout must be 0 (no vote) or between 30s and 5m in 30s steps'
        });
        expect(validateGameConfig({ ...validConfig, policyVoteTimeoutMs: POLICY_VOTE_TIMEOUT_MS_MAX + 1 })).toEqual({
            valid: false,
            error: 'Policy vote timeout must be 0 (no vote) or between 30s and 5m in 30s steps'
        });
    });

    it('rejects out-of-range scenario mutators when provided', () => {
        expect(validateGameConfig({ ...validConfig, blackSwanMultiplier: BLACK_SWAN_MULTIPLIER_MAX + 0.01 })).toEqual({
            valid: false,
            error: `blackSwanMultiplier must be between 0 and ${BLACK_SWAN_MULTIPLIER_MAX}`
        });
        expect(validateGameConfig({ ...validConfig, inflationVolatilityMultiplier: 0.1 })).toEqual({
            valid: false,
            error: 'inflationVolatilityMultiplier must be between 0.25 and 2'
        });
        expect(
            validateGameConfig({ ...validConfig, btcPassiveAdoptionDailyK: BTC_PASSIVE_ADOPTION_DAILY_K_MAX + 0.00001 })
        ).toEqual({
            valid: false,
            error: `btcPassiveAdoptionDailyK must be between ${BTC_PASSIVE_ADOPTION_DAILY_K_MIN} and ${BTC_PASSIVE_ADOPTION_DAILY_K_MAX}`
        });
        expect(validateGameConfig({ ...validConfig, negativeOutcomeBias: NEGATIVE_OUTCOME_BIAS_MIN - 0.01 })).toEqual({
            valid: false,
            error: `negativeOutcomeBias must be between ${NEGATIVE_OUTCOME_BIAS_MIN} and ${NEGATIVE_OUTCOME_BIAS_MAX}`
        });
        expect(validateGameConfig({ ...validConfig, negativeOutcomeBias: NEGATIVE_OUTCOME_BIAS_MAX + 0.01 })).toEqual({
            valid: false,
            error: `negativeOutcomeBias must be between ${NEGATIVE_OUTCOME_BIAS_MIN} and ${NEGATIVE_OUTCOME_BIAS_MAX}`
        });
    });
});

describe('validatePlayerSetup', () => {
    const validSetup = {
        companyName: 'Acme',
        industry: 'ai_ml',
        location: 'san_francisco',
        startingTier: 'small'
    };

    it('accepts valid setup', () => {
        expect(validatePlayerSetup(validSetup)).toEqual({ valid: true });
    });

    it('rejects non-object setup', () => {
        expect(validatePlayerSetup(null)).toEqual({ valid: false, error: 'Player setup is required' });
    });

    it('rejects missing company name', () => {
        expect(validatePlayerSetup({ ...validSetup, companyName: '' })).toEqual({
            valid: false,
            error: 'Company name is required'
        });
    });

    it('rejects company names longer than 40 characters', () => {
        expect(validatePlayerSetup({ ...validSetup, companyName: 'a'.repeat(41) })).toEqual({
            valid: false,
            error: 'Company name must be 40 characters or fewer'
        });
    });

    it('rejects invalid industry', () => {
        expect(validatePlayerSetup({ ...validSetup, industry: 'invalid' })).toEqual({
            valid: false,
            error: 'Invalid industry'
        });
    });

    it('rejects invalid location', () => {
        expect(validatePlayerSetup({ ...validSetup, location: 'invalid' })).toEqual({
            valid: false,
            error: 'Invalid location'
        });
    });

    it('rejects invalid starting tier', () => {
        expect(validatePlayerSetup({ ...validSetup, startingTier: 'invalid' })).toEqual({
            valid: false,
            error: 'Invalid starting tier'
        });
    });

    it('accepts every configured starting tier', () => {
        for (const tier of STARTING_TIER_IDS) {
            expect(validatePlayerSetup({ ...validSetup, startingTier: tier })).toEqual({ valid: true });
        }
    });
});

describe('versionConflictResponse', () => {
    it('returns 409 response with conflict details', async () => {
        const err = new VersionConflictError('its-x', 100, 200, 'Game was modified');
        const response = versionConflictResponse(err);
        expect(response.status).toBe(409);
        const body = (await response.json()) as {
            code: string;
            expectedLastUpdateAt: number;
            actualLastUpdateAt: number;
        };
        expect(body.code).toBe('VERSION_CONFLICT');
        expect(body.expectedLastUpdateAt).toBe(100);
        expect(body.actualLastUpdateAt).toBe(200);
    });
});

describe('parseValidGameIdParam', () => {
    it('returns ok with gameId for valid its- id', () => {
        const result = parseValidGameIdParam('its-abc');
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.gameId).toBe('its-abc');
        }
    });

    it('returns 400 response for invalid id', async () => {
        const result = parseValidGameIdParam('bad-id');
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.response.status).toBe(400);
            const body = (await result.response.json()) as { error: string };
            expect(body.error).toContain('Invalid game ID format');
            expect(body.error).toContain('bad-id');
        }
    });

    it('returns 400 with (empty) for undefined', async () => {
        const result = parseValidGameIdParam(undefined);
        expect(result.ok).toBe(false);
        if (!result.ok) {
            const body = (await result.response.json()) as { error: string };
            expect(body.error).toContain('(empty)');
        }
    });
});

describe('getHumanPlayerIds', () => {
    it('returns human player IDs only', () => {
        const game = {
            players: [
                { playerId: 'p1', isAI: false },
                { playerId: 'p2', isAI: true },
                { playerId: 'p3', isAI: false }
            ]
        } as any;
        const ids = getHumanPlayerIds(game);
        expect(ids.size).toBe(2);
        expect(ids.has('p1')).toBe(true);
        expect(ids.has('p3')).toBe(true);
        expect(ids.has('p2')).toBe(false);
    });

    it('returns empty set when no human players', () => {
        const game = { players: [{ playerId: 'ai1', isAI: true }] } as any;
        expect(getHumanPlayerIds(game).size).toBe(0);
    });
});
