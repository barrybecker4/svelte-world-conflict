import { describe, expect, it } from 'vitest';
import { normalizeVerifyRedirectLocation } from './normalizeVerifyRedirect';

describe('normalizeVerifyRedirectLocation', () => {
    it('keeps same-origin paths relative', () => {
        expect(normalizeVerifyRedirectLocation('/game/abc', 'https://example.com', 'https://example.com')).toBe(
            '/game/abc'
        );
    });

    it('returns absolute urls with different origin unchanged', () => {
        expect(
            normalizeVerifyRedirectLocation('https://prod.example.com/home', 'https://local.test', 'https://prod.example.com')
        ).toBe('https://prod.example.com/home');
    });
});
