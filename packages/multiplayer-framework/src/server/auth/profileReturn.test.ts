import { describe, expect, it } from 'vitest';
import {
    canonicalGameOrigin,
    isExternalProfileReturn,
    resolvePostVerifyLocation,
    resolveProfileReturnTo
} from './profileReturn';

describe('resolveProfileReturnTo', () => {
    it('returns null when next is missing or empty', () => {
        expect(resolveProfileReturnTo(null)).toBeNull();
        expect(resolveProfileReturnTo(undefined)).toBeNull();
        expect(resolveProfileReturnTo('')).toBeNull();
        expect(resolveProfileReturnTo('   ')).toBeNull();
    });

    it('allows relative paths and barrybecker4.org absolute URLs', () => {
        expect(resolveProfileReturnTo('/')).toBe('/');
        expect(resolveProfileReturnTo('https://q-day.barrybecker4.org/')).toBe('https://q-day.barrybecker4.org/');
    });

    it('rejects pages.dev and other non-allowlisted hosts', () => {
        expect(resolveProfileReturnTo('https://q-day.pages.dev/')).toBeNull();
        expect(resolveProfileReturnTo('https://evil.example.com/')).toBeNull();
    });
});

describe('canonicalGameOrigin', () => {
    it('keeps barrybecker4.org request origins', () => {
        expect(
            canonicalGameOrigin('https://q-day.barrybecker4.org', {
                AUTH_APP_BASE_URL: 'https://q-day.barrybecker4.org'
            })
        ).toBe('https://q-day.barrybecker4.org');
    });

    it('rewrites pages.dev origins to AUTH_APP_BASE_URL when configured', () => {
        expect(
            canonicalGameOrigin('https://q-day.pages.dev', {
                AUTH_APP_BASE_URL: 'https://q-day.barrybecker4.org'
            })
        ).toBe('https://q-day.barrybecker4.org');
    });

    it('keeps pages.dev when AUTH_APP_BASE_URL is missing or also pages.dev', () => {
        expect(canonicalGameOrigin('https://q-day.pages.dev', {})).toBe('https://q-day.pages.dev');
        expect(
            canonicalGameOrigin('https://q-day.pages.dev', {
                AUTH_APP_BASE_URL: 'https://q-day.pages.dev'
            })
        ).toBe('https://q-day.pages.dev');
    });

    it('does not rewrite localhost', () => {
        expect(
            canonicalGameOrigin('http://localhost:5194', {
                AUTH_APP_BASE_URL: 'https://q-day.barrybecker4.org'
            })
        ).toBe('http://localhost:5194');
    });
});

describe('isExternalProfileReturn', () => {
    it('detects cross-origin absolute returns', () => {
        expect(isExternalProfileReturn('https://q-day.barrybecker4.org/', 'https://account.barrybecker4.org')).toBe(
            true
        );
        expect(isExternalProfileReturn('/games', 'https://account.barrybecker4.org')).toBe(false);
        expect(
            isExternalProfileReturn('https://account.barrybecker4.org/settings', 'https://account.barrybecker4.org')
        ).toBe(false);
    });
});

describe('resolvePostVerifyLocation', () => {
    const account = 'https://account.barrybecker4.org';

    it('sends users with a display name straight to the safe next target', () => {
        expect(
            resolvePostVerifyLocation({
                next: 'https://q-day.barrybecker4.org/',
                fallback: '/profile',
                displayName: 'Rich',
                accountBaseUrl: account
            })
        ).toBe('https://q-day.barrybecker4.org/');
    });

    it('sends users without a display name to profile with next preserved', () => {
        expect(
            resolvePostVerifyLocation({
                next: 'https://q-day.barrybecker4.org/',
                fallback: '/profile',
                displayName: null,
                accountBaseUrl: account
            })
        ).toBe(
            'https://account.barrybecker4.org/profile?next=' + encodeURIComponent('https://q-day.barrybecker4.org/')
        );
    });

    it('does not nest profile when fallback is already profile', () => {
        expect(
            resolvePostVerifyLocation({
                next: null,
                fallback: '/profile',
                displayName: null,
                accountBaseUrl: account
            })
        ).toBe('https://account.barrybecker4.org/profile');
    });
});
