import { describe, expect, it } from 'vitest';
import { isAbsoluteAuthRedirect, resolveAuthRedirect } from './safeAuthRedirect';

describe('resolveAuthRedirect', () => {
    it('returns fallback when next is missing', () => {
        expect(resolveAuthRedirect(null, '/profile')).toBe('/profile');
        expect(resolveAuthRedirect('', '/')).toBe('/');
    });

    it('allows relative paths', () => {
        expect(resolveAuthRedirect('/account', '/')).toBe('/account');
        expect(resolveAuthRedirect('/profile?x=1', '/')).toBe('/profile?x=1');
    });

    it('rejects protocol-relative URLs', () => {
        expect(resolveAuthRedirect('//evil.com', '/')).toBe('/');
    });

    it('allows https barrybecker4.org hosts', () => {
        expect(resolveAuthRedirect('https://galactic-conflict.barrybecker4.org/', '/')).toBe(
            'https://galactic-conflict.barrybecker4.org/'
        );
        expect(resolveAuthRedirect('https://barrybecker4.org/multiplayer-games/', '/')).toBe(
            'https://barrybecker4.org/multiplayer-games/'
        );
    });

    it('rejects non-allowlisted hosts', () => {
        expect(resolveAuthRedirect('https://evil.example.com/', '/safe')).toBe('/safe');
    });

    it('rejects Cloudflare Pages hosts so SSO returns use the custom domain', () => {
        expect(resolveAuthRedirect('https://q-day.pages.dev/', '/profile')).toBe('/profile');
        expect(resolveAuthRedirect('https://q-day.pages.dev/', '')).toBe('');
    });

    it('rejects http on public hosts', () => {
        expect(resolveAuthRedirect('http://galactic-conflict.barrybecker4.org/', '/')).toBe('/');
    });

    it('allows http localhost for local next redirects', () => {
        expect(resolveAuthRedirect('http://localhost:5173/', '/')).toBe('http://localhost:5173/');
    });
});

describe('isAbsoluteAuthRedirect', () => {
    it('detects absolute URLs', () => {
        expect(isAbsoluteAuthRedirect('https://a.barrybecker4.org/')).toBe(true);
        expect(isAbsoluteAuthRedirect('/account')).toBe(false);
    });
});
