import { describe, expect, it } from 'vitest';
import { normalizeVerifyRedirectLocation } from 'multiplayer-framework/server';

describe('normalizeVerifyRedirectLocation', () => {
    it('strips same-origin URL to pathname', () => {
        expect(
            normalizeVerifyRedirectLocation('http://localhost:5177/configure?x=1', 'http://localhost:5177', '')
        ).toBe('/configure?x=1');
    });

    it('strips appBaseUrl prefix on parse failure', () => {
        expect(
            normalizeVerifyRedirectLocation(
                'http://localhost:5177/account',
                'http://localhost:5177',
                'http://localhost:5177'
            )
        ).toBe('/account');
    });

    it('returns path unchanged when external origin', () => {
        expect(
            normalizeVerifyRedirectLocation(
                'https://evil.example/phish',
                'http://localhost:5177',
                'http://localhost:5177'
            )
        ).toBe('https://evil.example/phish');
    });
});
