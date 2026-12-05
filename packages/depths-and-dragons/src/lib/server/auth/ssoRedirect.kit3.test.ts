import { describe, expect, it } from 'vitest';
import { redirect } from '@sveltejs/kit';
import {
    accountPlatformRedirectOpts,
    buildAccountPlatformLoginUrl
} from 'multiplayer-framework/server';

/**
 * Regression: SvelteKit 3 rejects external redirects unless opted in.
 * Without this, /login and /configure return 500 after magic-link sign-in.
 */
describe('account platform SSO redirect (SvelteKit 3)', () => {
    const accountBase = 'https://account.barrybecker4.org';
    const location = buildAccountPlatformLoginUrl(
        accountBase,
        'https://depths-and-dragons.barrybecker4.org/configure'
    );

    it('rejects bare external redirect (production 500 mode)', () => {
        expect(() => redirect(302, location)).toThrow(/redirect_external_not_allowed/);
    });

    it('allows external redirect with accountPlatformRedirectOpts', () => {
        try {
            redirect(302, location, accountPlatformRedirectOpts(accountBase));
            expect.unreachable('redirect should throw');
        } catch (e) {
            expect(e).toMatchObject({ status: 302, location });
        }
    });
});
