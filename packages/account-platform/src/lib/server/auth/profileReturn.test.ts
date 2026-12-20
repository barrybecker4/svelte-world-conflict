import { describe, expect, it } from 'vitest';
import { resolveProfileReturnTo } from 'multiplayer-framework/server';

/**
 * Account profile load uses resolveProfileReturnTo for ?next=.
 * Keep a package-local regression so account-platform does not drop the dependency.
 */
describe('account profile return target', () => {
    it('accepts Q-Day custom-domain next and rejects pages.dev', () => {
        expect(resolveProfileReturnTo('https://q-day.barrybecker4.org/')).toBe('https://q-day.barrybecker4.org/');
        expect(resolveProfileReturnTo('https://q-day.pages.dev/')).toBeNull();
    });
});
