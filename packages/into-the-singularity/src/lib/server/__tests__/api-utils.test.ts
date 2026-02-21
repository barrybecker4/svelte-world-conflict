import { describe, it, expect } from 'vitest';
import { validateGameConfig, validatePlayerSetup } from '../api-utils';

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

    it('rejects non-object config', () => {
        expect(validateGameConfig(null)).toEqual({ valid: false, error: 'Game configuration is required' });
        expect(validateGameConfig(undefined)).toEqual({ valid: false, error: 'Game configuration is required' });
    });

    it('rejects invalid maxPlayers', () => {
        expect(validateGameConfig({ ...validConfig, maxPlayers: 1 })).toEqual({
            valid: false,
            error: 'Max players must be between 2 and 100'
        });
        expect(validateGameConfig({ ...validConfig, maxPlayers: 101 })).toEqual({
            valid: false,
            error: 'Max players must be between 2 and 100'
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
});

describe('validatePlayerSetup', () => {
    const validSetup = {
        companyName: 'Acme',
        industry: 'ai_ml',
        location: 'san_francisco',
        startingTier: 'seed'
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
});
