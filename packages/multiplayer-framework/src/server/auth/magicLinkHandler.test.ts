import { describe, expect, it } from 'vitest';
import type { AuthConfig } from '../../shared/auth/types';
import { resolveAppBaseUrl } from './magicLinkHandler';

const baseConfig: AuthConfig = {
    cookieName: 'test_session',
    sessionTtlSeconds: 3600,
    magicLinkTtlSeconds: 900,
    appBaseUrl: 'http://localhost:5177',
    appName: 'Test',
    requirePaidSubscription: false
};

describe('resolveAppBaseUrl', () => {
    it('uses request origin on localhost', () => {
        const request = new Request('http://localhost:5177/login');
        expect(resolveAppBaseUrl(request, baseConfig)).toBe('http://localhost:5177');
    });

    it('uses request origin on 127.0.0.1', () => {
        const request = new Request('http://127.0.0.1:5177/login');
        expect(resolveAppBaseUrl(request, baseConfig)).toBe('http://127.0.0.1:5177');
    });

    it('uses request origin on production when appBaseUrl is localhost default', () => {
        const request = new Request('https://depths-and-dragons.pages.dev/login');
        expect(resolveAppBaseUrl(request, baseConfig)).toBe('https://depths-and-dragons.pages.dev');
    });

    it('uses configured appBaseUrl on production when set to a public URL', () => {
        const request = new Request('https://depths-and-dragons.pages.dev/login');
        const config = { ...baseConfig, appBaseUrl: 'https://play.example.com' };
        expect(resolveAppBaseUrl(request, config)).toBe('https://play.example.com');
    });

    it('strips trailing slash from configured URL', () => {
        const request = new Request('https://play.example.com/login');
        const config = { ...baseConfig, appBaseUrl: 'https://play.example.com/' };
        expect(resolveAppBaseUrl(request, config)).toBe('https://play.example.com');
    });
});
