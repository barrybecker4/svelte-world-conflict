import { describe, expect, it } from 'vitest';
import { resolveHomeNewGameNavigation, resolveJoinByGameIdStatus } from './homeNavigation';

describe('resolveJoinByGameIdStatus', () => {
    it('opens join dialog for pending games with open slots', () => {
        expect(resolveJoinByGameIdStatus('PENDING', 1)).toEqual({
            type: 'openJoinDialog',
            slotIndex: 1
        });
    });

    it('returns error when pending game is full', () => {
        expect(resolveJoinByGameIdStatus('PENDING', -1).type).toBe('error');
    });

    it('routes paused games to game page', () => {
        expect(resolveJoinByGameIdStatus('PAUSED', 0).type).toBe('goToGame');
    });

    it('rejects completed games', () => {
        expect(resolveJoinByGameIdStatus('COMPLETED', 0).type).toBe('error');
    });
});

describe('resolveHomeNewGameNavigation', () => {
    const signIn = 'https://account.barrybecker4.org/login?next=https%3A%2F%2Fdepths%2Fconfigure';

    it('routes entitled verified users to configure', () => {
        expect(
            resolveHomeNewGameNavigation({
                emailVerified: true,
                isEntitled: true,
                signInToConfigureUrl: signIn
            })
        ).toBe('/configure');
    });

    it('routes unentitled users to account', () => {
        expect(
            resolveHomeNewGameNavigation({
                emailVerified: true,
                isEntitled: false,
                signInToConfigureUrl: signIn
            })
        ).toBe('/account');
    });

    it('routes unverified users to account-platform login', () => {
        expect(
            resolveHomeNewGameNavigation({
                emailVerified: false,
                isEntitled: true,
                signInToConfigureUrl: signIn
            })
        ).toBe(signIn);
    });
});
