import { describe, expect, it } from 'vitest';
import {
    absoluteReturnUrl,
    accountPlatformRedirectOpts,
    buildAccountPlatformLoginUrl,
    getAccountPlatformBaseUrl
} from './accountPlatformUrl';

describe('getAccountPlatformBaseUrl', () => {
    it('uses ACCOUNT_PLATFORM_URL when set', () => {
        expect(getAccountPlatformBaseUrl({ ACCOUNT_PLATFORM_URL: 'https://account.example.org/' })).toBe(
            'https://account.example.org'
        );
    });

    it('defaults to local account app for localhost request origin', () => {
        expect(getAccountPlatformBaseUrl({}, 'http://localhost:5177')).toBe('http://localhost:5191');
    });

    it('defaults to production account origin otherwise', () => {
        expect(getAccountPlatformBaseUrl({}, 'https://depths-and-dragons.barrybecker4.org')).toBe(
            'https://account.barrybecker4.org'
        );
    });
});

describe('buildAccountPlatformLoginUrl', () => {
    it('encodes next and optional reason', () => {
        const url = buildAccountPlatformLoginUrl(
            'https://account.barrybecker4.org',
            'https://depths-and-dragons.barrybecker4.org/configure',
            { reason: 'auth-setup' }
        );
        expect(url).toContain('https://account.barrybecker4.org/login?');
        expect(url).toContain('next=https%3A%2F%2Fdepths-and-dragons.barrybecker4.org%2Fconfigure');
        expect(url).toContain('reason=auth-setup');
    });
});

describe('accountPlatformRedirectOpts', () => {
    it('returns SvelteKit 3 external allowlist for the account origin', () => {
        expect(accountPlatformRedirectOpts('https://account.barrybecker4.org/')).toEqual({
            external: ['https://account.barrybecker4.org']
        });
    });
});

describe('absoluteReturnUrl', () => {
    it('joins relative paths', () => {
        expect(absoluteReturnUrl('https://game.example.org', '/configure')).toBe(
            'https://game.example.org/configure'
        );
    });

    it('keeps absolute URLs', () => {
        expect(absoluteReturnUrl('https://game.example.org', 'https://other.example.org/x')).toBe(
            'https://other.example.org/x'
        );
    });
});
